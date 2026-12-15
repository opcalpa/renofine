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
import { becomeUserByEmail, sendReturnLink } from './guestAccount';
import i18n from '@/i18n/config';
import type { FloorMapShape } from '@/components/floormap/types';
import { createPlanInDB, saveShapesForPlan } from '@/components/floormap/utils/plans';
import { copyShapesForNewPlan } from './demoDrawingCopy';
import { carryDemoPrices } from '@/lib/priceList';

export type SaveDrawingResult =
  | { status: 'saved'; projectId: string; emailed: boolean }
  /** The address already has an account; `linkSent` = a sign-in link is on its way. */
  | { status: 'email-taken'; linkSent: boolean }
  | { status: 'failed'; message: string };

/** `projectName`: what the new project is called; "Min ritning" when not given. */
export async function saveDemoDrawing(email: string, shapes: FloorMapShape[], projectName?: string): Promise<SaveDrawingResult> {
  const user = await becomeUserByEmail(email);
  if (user.status !== 'user') return user;
  const { profileId: ownerId, signedIn } = user;

  const { data: project, error: projectError } = await supabase
    .from('projects')
    .insert({ name: projectName || i18n.t('demoSave.projectName', 'Min ritning'), owner_id: ownerId })
    .select('id')
    .single();
  if (projectError || !project) return { status: 'failed', message: projectError?.message ?? 'No project' };

  // A failed save leaves nothing behind: an empty "Min ritning" became where the app sent her next time.
  const giveUp = async (message: string): Promise<SaveDrawingResult> => {
    await supabase.from('projects').delete().eq('id', project.id);
    return { status: 'failed', message };
  };
  const plan = await createPlanInDB(project.id, i18n.t('floorPlans.defaultName', 'Planritning 1'), { quiet: true });
  if (!plan) return giveUp('No plan');
  const saved = await saveShapesForPlan(plan.id, copyShapesForNewPlan(shapes, plan.id), { intoNewProject: true });
  if (!saved) return giveUp('Shapes not saved');
  // The prices she typed come along to the account's price list; a failure here never loses the drawing.
  await carryDemoPrices(project.id);

  // The e-mailed link is how they get back here, from any device.
  const emailed = !signedIn && (await sendReturnLink(email, `/projects/${project.id}?tab=spaceplanner&subtab=floorplan`));
  return { status: 'saved', projectId: project.id, emailed };
}
