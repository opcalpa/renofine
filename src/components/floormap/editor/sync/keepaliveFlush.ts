/**
 * Last-chance save while the page unloads.
 *
 * The Supabase client's requests die with the page, and `saveShapesForPlan`
 * needs four round trips anyway. This sends the same effect as two
 * fire-and-forget PostgREST calls with `keepalive`, which the browser finishes
 * after the page is gone:
 *  - DELETE every row of the plan that is no longer on it (the reported loss:
 *    deleted shapes coming back after a reload), and
 *  - an upsert of the current shapes.
 *
 * Keepalive bodies share a ~64 KB budget, so a larger upsert is sent as a
 * normal request (best effort). Clearing `rooms.floor_plan_position` for
 * deleted room shapes is left to the next regular save.
 */

import { FloorMapShape } from '../../types';
import { shapeToRow } from '../../utils/plans';
import { planDiff } from '../../utils/planBaseline';

const KEEPALIVE_BODY_LIMIT = 60_000;
const MAX_URL_LENGTH = 8_000;

interface FlushParams {
  planId: string;
  projectId: string | null;
  accessToken: string;
  shapes: FloorMapShape[];
}

function send(url: string, init: RequestInit, keepalive: boolean): void {
  try {
    void fetch(url, { ...init, keepalive }).catch(() => undefined);
  } catch {
    // Over the keepalive budget — nothing more can be done while unloading.
  }
}

export function flushShapesWithKeepalive({ planId, projectId, accessToken, shapes }: FlushParams): void {
  const baseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!baseUrl || !anonKey) return;

  const endpoint = `${baseUrl}/rest/v1/floor_map_shapes`;
  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    Prefer: 'return=minimal',
  };

  // With a baseline only this session's own changes go out (another tab's new
  // shapes are not deleted); without one, the whole plan as before.
  const diff = planDiff(planId, shapes);
  const quoted = (ids: string[]) => encodeURIComponent(ids.map((id) => `"${id}"`).join(','));
  const deleteUrl = diff
    ? diff.deleteIds.length > 0
      ? `${endpoint}?plan_id=eq.${encodeURIComponent(planId)}&id=in.(${quoted(diff.deleteIds)})`
      : null
    : `${endpoint}?plan_id=eq.${encodeURIComponent(planId)}` +
      (shapes.length > 0 ? `&id=not.in.(${quoted(shapes.map((s) => s.id))})` : '');
  if (deleteUrl && deleteUrl.length <= MAX_URL_LENGTH) send(deleteUrl, { method: 'DELETE', headers }, true);

  const toWrite = diff ? diff.upsert : shapes;
  if (toWrite.length === 0 || !projectId) return;
  const body = JSON.stringify(toWrite.map((s) => shapeToRow(s, planId, projectId)));
  const fits = new TextEncoder().encode(body).length <= KEEPALIVE_BODY_LIMIT;
  send(
    `${endpoint}?on_conflict=id`,
    {
      method: 'POST',
      headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body,
    },
    fits
  );
}
