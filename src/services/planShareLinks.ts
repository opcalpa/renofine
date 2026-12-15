/**
 * Dela ritningen som en länk (beslut-fable-2026-12-14 § 3): one open link per project. Opening it gives
 * the visitor an ordinary read-only share of the drawing (redeem_plan_link); closing it takes that away.
 */
import { supabase } from '@/integrations/supabase/client';

export type PlanLinkView = 'plan' | 'wall' | '3d' | 'walk';
export const PLAN_LINK_VIEWS: readonly PlanLinkView[] = ['plan', 'wall', '3d', 'walk'];

export interface PlanShareLink {
  id: string;
  token: string;
  startView: PlanLinkView;
  startRoom: string | null;
  openedCount: number;
  lastOpenedAt: string | null;
}

export type RedeemResult =
  | { status: 'open'; projectId: string; projectName: string; ownerName: string | null; startView: PlanLinkView; startRoom: string | null }
  | { status: 'closed' };

export const asPlanLinkView = (value: string | null | undefined): PlanLinkView =>
  PLAN_LINK_VIEWS.includes(value as PlanLinkView) ? (value as PlanLinkView) : 'plan';

type LinkRow = {
  id: string;
  token: string;
  start_view: string;
  start_room: string | null;
  opened_count: number;
  last_opened_at: string | null;
};

const fromRow = (row: LinkRow): PlanShareLink => ({
  id: row.id,
  token: row.token,
  startView: asPlanLinkView(row.start_view),
  startRoom: row.start_room,
  openedCount: row.opened_count,
  lastOpenedAt: row.last_opened_at,
});

const COLUMNS = 'id, token, start_view, start_room, opened_count, last_opened_at';

/** The project's open link, or null when there is none (or the caller does not own the project). */
export async function fetchOpenPlanLink(projectId: string): Promise<PlanShareLink | null> {
  const { data, error } = await supabase
    .from('plan_share_links')
    .select(COLUMNS)
    .eq('project_id', projectId)
    .is('revoked_at', null)
    .maybeSingle();
  if (error) throw error;
  return data ? fromRow(data) : null;
}

export async function createPlanLink(projectId: string, profileId: string): Promise<PlanShareLink> {
  const { data, error } = await supabase
    .from('plan_share_links')
    .insert({ project_id: projectId, created_by: profileId })
    .select(COLUMNS)
    .single();
  if (error) {
    // Another tab made one a moment ago: one open link per project, so that one is the link.
    if (error.code === '23505') {
      const open = await fetchOpenPlanLink(projectId);
      if (open) return open;
    }
    throw error;
  }
  return fromRow(data);
}

/** Where a bare link starts; the address's own ?view= and &room= still win. */
export async function updatePlanLinkStart(linkId: string, view: PlanLinkView, room: string | null): Promise<void> {
  const { error } = await supabase.from('plan_share_links').update({ start_view: view, start_room: room }).eq('id', linkId);
  if (error) throw error;
}

export async function closePlanLink(linkId: string): Promise<void> {
  const { error } = await supabase.rpc('close_plan_link', { p_link_id: linkId });
  if (error) throw error;
}

export async function redeemPlanLink(token: string): Promise<RedeemResult> {
  const { data, error } = await supabase.rpc('redeem_plan_link', { p_token: token });
  if (error) throw error;
  const answer = (data ?? {}) as Record<string, unknown>;
  if (answer.status !== 'open' || typeof answer.project_id !== 'string') return { status: 'closed' };
  return {
    status: 'open',
    projectId: answer.project_id,
    projectName: typeof answer.project_name === 'string' ? answer.project_name : '',
    ownerName: typeof answer.owner_name === 'string' && answer.owner_name ? answer.owner_name : null,
    startView: asPlanLinkView(typeof answer.start_view === 'string' ? answer.start_view : null),
    startRoom: typeof answer.start_room === 'string' ? answer.start_room : null,
  };
}

/** The address to send: `/r/<kod>`, with the start view and room only when they differ from the plan. */
export function planLinkUrl(origin: string, token: string, view: PlanLinkView, room: string | null): string {
  const params = new URLSearchParams();
  if (view !== 'plan') params.set('view', view);
  if (room) params.set('room', room);
  const query = params.toString();
  return `${origin}/r/${token}${query ? `?${query}` : ''}`;
}
