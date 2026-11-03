/**
 * A guest becomes a user from an e-mail address and nothing else (PLG-domen 1 nov, guest-can-draw B lat).
 *
 * Only now is a user created: an anonymous Supabase user that the address is attached to, so the id never
 * changes and the e-mailed link brings them back to the same account. An address that already has an
 * account gets its sign-in link instead, before any anonymous user exists. What the guest already chose
 * (language, role, that the welcome is done) goes into the new profile, so nothing is asked twice.
 */

import { supabase } from '@/integrations/supabase/client';
import i18n from '@/i18n/config';

export type BecomeUserResult =
  | { status: 'user'; profileId: string; signedIn: boolean }
  /** The address already has an account; `linkSent` = a sign-in link is on its way. */
  | { status: 'email-taken'; linkSent: boolean }
  | { status: 'failed'; message: string };

/** Supabase's answer when a sign-in link is asked for an address without an account. */
const NO_ACCOUNT = /otp_disabled|signups? not allowed|user not found/i;

export async function becomeUserByEmail(email: string): Promise<BecomeUserResult> {
  // A new profile carries the default language, and useProfileLanguage switches the app to it the moment
  // a user exists: the visitor's own language is kept and written to the profile instead.
  const language = i18n.resolvedLanguage ?? i18n.language;
  const { data: sessionData } = await supabase.auth.getSession();
  const existing = sessionData.session?.user;
  const signedIn = !!existing && !existing.is_anonymous;

  if (!signedIn && !existing) {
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
    const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${window.location.origin}/projects` });
    if (error) {
      if (error.code === 'email_exists' || /already been registered|already registered/i.test(error.message)) {
        return { status: 'email-taken', linkSent: false };
      }
      return { status: 'failed', message: error.message };
    }
    // The address makes the user permanent at once (autoconfirm), but the session's token still says
    // anonymous until it is renewed, and RLS reads the token: inviting someone was refused (nattprovet 3 nov).
    const refreshed = await supabase.auth.refreshSession();
    if (refreshed.error) return { status: 'failed', message: refreshed.error.message };
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return { status: 'failed', message: 'No user' };
  const { data: profile, error: profileError } = await supabase.from('profiles').select('id').eq('user_id', user.id).single();
  if (profileError || !profile) return { status: 'failed', message: profileError?.message ?? 'No profile' };
  if (!signedIn) {
    const role = localStorage.getItem('guest_user_type');
    await supabase
      .from('profiles')
      .update({
        // handle_new_user names everyone without a name "User"; an empty name greets them as "du" instead.
        name: '',
        language_preference: language,
        ...(role === 'homeowner' || role === 'contractor' ? { onboarding_user_type: role } : {}),
        ...(role === 'contractor' ? { is_professional: true } : {}),
        ...(localStorage.getItem('guest_onboarding_completed') ? { onboarding_welcome_completed: true } : {}),
      })
      .eq('id', profile.id);
    if (i18n.language !== language) await i18n.changeLanguage(language);
  }
  return { status: 'user', profileId: profile.id, signedIn };
}

/** The e-mailed link is how a new user gets back to `path`, from any device. */
export async function sendReturnLink(email: string, path: string): Promise<boolean> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}${path}` },
  });
  return !error;
}
