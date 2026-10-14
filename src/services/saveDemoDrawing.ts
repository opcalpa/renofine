/**
 * "Spara min ritning" — the visitor's demo drawing becomes their own project
 * (guest-can-draw, nivå 1, B lat).
 *
 * The visitor gives an e-mail address and nothing else. Only now is a user
 * created: an anonymous Supabase user that the address is attached to, so
 * the id never changes — when they come back through the e-mailed link the
 * project is simply theirs. Someone already signed in skips all of that and
 * just gets the copy in their own account.
 *
 * The drawing is copied, not moved — see demoDrawingCopy.ts.
 */

import { supabase } from '@/integrations/supabase/client';
import i18n from '@/i18n/config';
import type { FloorMapShape } from '@/components/floormap/types';
import { createPlanInDB, saveShapesForPlan } from '@/components/floormap/utils/plans';
import { copyShapesForNewPlan } from './demoDrawingCopy';

export type SaveDrawingResult =
  | { status: 'saved'; projectId: string; emailed: boolean }
  /** The address already has an account; `linkSent` = a sign-in link is on its way. */
  | { status: 'email-taken'; linkSent: boolean }
  | { status: 'failed'; message: string };

/** Supabase's answer when a sign-in link is asked for an address without an account. */
const NO_ACCOUNT = /otp_disabled|signups? not allowed|user not found/i;

export async function saveDemoDrawing(email: string, shapes: FloorMapShape[]): Promise<SaveDrawingResult> {
  // A new profile carries the default language, and useProfileLanguage
  // switches the app to it the moment a user exists — the visitor's own
  // language is kept and written to the profile instead.
  const language = i18n.resolvedLanguage ?? i18n.language;
  const { data: sessionData } = await supabase.auth.getSession();
  const existing = sessionData.session?.user;
  const signedIn = !!existing && !existing.is_anonymous;

  if (!signedIn && !existing) {
    // An address with an account gets its sign-in link here, before any
    // anonymous user exists: nothing to throw away, no session to swap.
    const probe = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/start` },
    });
    if (!probe.error) return { status: 'email-taken', linkSent: true };
    if (!NO_ACCOUNT.test(`${probe.error.code ?? ''} ${probe.error.message}`)) {
      return { status: 'failed', message: probe.error.message };
    }
  }

  if (!signedIn) {
    if (!existing) {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) return { status: 'failed', message: error.message };
    }
    const redirect = `${window.location.origin}/projects`;
    const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: redirect });
    if (error) {
      if (error.code === 'email_exists' || /already been registered|already registered/i.test(error.message)) {
        return { status: 'email-taken', linkSent: false };
      }
      return { status: 'failed', message: error.message };
    }
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return { status: 'failed', message: 'No user' };
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id')
    .eq('user_id', user.id)
    .single();
  if (profileError || !profile) return { status: 'failed', message: profileError?.message ?? 'No profile' };
  if (!signedIn) {
    await supabase.from('profiles').update({ language_preference: language }).eq('id', profile.id);
    if (i18n.language !== language) await i18n.changeLanguage(language);
  }

  const { data: project, error: projectError } = await supabase
    .from('projects')
    .insert({ name: i18n.t('demoSave.projectName', 'Min ritning'), owner_id: profile.id })
    .select('id')
    .single();
  if (projectError || !project) return { status: 'failed', message: projectError?.message ?? 'No project' };

  const plan = await createPlanInDB(project.id, i18n.t('floorPlans.defaultName', 'Planritning 1'), { quiet: true });
  if (!plan) return { status: 'failed', message: 'No plan' };
  const saved = await saveShapesForPlan(plan.id, copyShapesForNewPlan(shapes, plan.id));
  if (!saved) return { status: 'failed', message: 'Shapes not saved' };

  // The e-mailed link is how they get back here, from any device.
  let emailed = false;
  if (!signedIn) {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/projects/${project.id}?tab=spaceplanner&subtab=floorplan`,
      },
    });
    emailed = !error;
  }
  return { status: 'saved', projectId: project.id, emailed };
}
