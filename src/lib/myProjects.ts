/**
 * The projects to OFFER someone in a picker.
 *
 * `projects`-policyn börjar med `is_system_admin() OR …`, så en systemadmin når
 * varje projekt i databasen. Det är avsiktligt för admin-vyn — men en
 * projektväljare i ett vardagsflöde ska aldrig ärva det. Carl såg 25 projekt i
 * mapp-släppet, varav 22 tillhörde andra (2026-08-26).
 *
 * Regeln bor i databasen (`my_project_ids()`): äger, är delad med, eller når via
 * adressen — utan admin-bypassen. Den här filen är bara vägen dit, så nästa
 * väljare som byggs har ett självklart ställe att fråga.
 *
 * FAIL CLOSED: går uppslaget fel returneras en tom lista, inte "visa allt".
 * En tom väljare är ett synligt fel; en väljare full av främmande projekt är
 * ett osynligt.
 */

import { supabase } from '@/integrations/supabase/client';

export async function myProjectIds(): Promise<string[]> {
  const { data, error } = await supabase.rpc('my_project_ids');
  if (error) {
    console.error('Failed to resolve own projects:', error);
    return [];
  }
  const ids = (data as unknown as string[]) ?? [];
  // A drawing someone sent as a link is not one of "my projects" (my_project_ids counts its share).
  const linkOnly = await planLinkOnlyProjectIds();
  return linkOnly.size ? ids.filter((id) => !linkOnly.has(id)) : ids;
}

/**
 * Projects someone reaches only through a plan link: every share row they have on it came from /r/<kod>
 * (`plan_link_id` set, Ritning = titta). Such a project is a drawing they were sent, not one of theirs, so a
 * list of "my projects" (Mina projekt, översikter, väljare) leaves it out. Pure, for the rows of one profile.
 */
export function planLinkOnly(shares: { project_id: string; plan_link_id: string | null }[]): Set<string> {
  const member = new Set(shares.filter((s) => s.plan_link_id === null).map((s) => s.project_id));
  return new Set(shares.filter((s) => s.plan_link_id !== null && !member.has(s.project_id)).map((s) => s.project_id));
}

/** The signed-in profile's projects reached only through a plan link. On a failed lookup nothing is left out. */
export async function planLinkOnlyProjectIds(): Promise<Set<string>> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Set();
  const { data: profile } = await supabase.from('profiles').select('id').eq('user_id', user.id).maybeSingle();
  if (!profile?.id) return new Set();
  const { data, error } = await supabase
    .from('project_shares')
    .select('project_id, plan_link_id')
    .eq('shared_with_user_id', profile.id)
    .not('plan_link_id', 'is', null);
  if (error) {
    console.error('Failed to read plan link shares:', error);
    return new Set();
  }
  if (!data?.length) return new Set();
  // A project with a member share as well is theirs: ask for those rows only when there are link rows at all.
  const { data: member } = await supabase
    .from('project_shares')
    .select('project_id, plan_link_id')
    .eq('shared_with_user_id', profile.id)
    .is('plan_link_id', null)
    .in('project_id', data.map((s) => s.project_id));
  return planLinkOnly([...data, ...(member ?? [])]);
}
