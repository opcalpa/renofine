/**
 * Where plan versions live: the floor_plan_versions table for a real project, the visitor's
 * draft in this browser for the demo (it owns no project, so the database refuses every write).
 */

import { v4 as uuidv4 } from 'uuid';
import { supabase } from '@/integrations/supabase/client';
import type { FloorMapShape } from '../../types';
import { addDraftVersion, readDraftVersions } from '../sync/demoDraft';
import { fromStoredShapes, nextRev, sortVersions, toStoredShapes, type PlanVersion, type StoredShape } from './planVersions';

interface VersionRow {
  id: string;
  plan_id: string;
  rev: string;
  name: string;
  created_at: string;
  shapes: StoredShape[] | null;
}

interface DbError {
  message: string;
  code?: string;
}

/** The generated client types do not know the table yet (migration 20261022121700). */
interface VersionsTable {
  select(columns: string): {
    eq(column: string, value: string): Promise<{ data: VersionRow[] | null; error: DbError | null }>;
  };
  insert(row: Record<string, unknown>): {
    select(columns: string): { single(): Promise<{ data: VersionRow | null; error: DbError | null }> };
  };
}

const table = () => (supabase as unknown as { from(name: string): VersionsTable }).from('floor_plan_versions');

const COLUMNS = 'id, plan_id, rev, name, created_at, shapes';

const fromRow = (r: VersionRow): PlanVersion => ({
  id: r.id,
  planId: r.plan_id,
  rev: r.rev,
  name: r.name ?? '',
  createdAt: r.created_at,
  shapes: fromStoredShapes(r.shapes ?? [], r.plan_id),
});

export interface Where {
  planId: string;
  projectId: string | null;
  /** The demo: versions live in this browser. */
  inBrowser: boolean;
}

export async function loadVersions(where: Where): Promise<PlanVersion[]> {
  if (where.inBrowser) {
    return sortVersions(
      readDraftVersions(where.planId).map((v) => ({ id: v.id, planId: where.planId, rev: v.rev, name: v.name, createdAt: v.createdAt, shapes: fromStoredShapes(v.shapes, where.planId) })),
    );
  }
  const { data, error } = await table().select(COLUMNS).eq('plan_id', where.planId);
  if (error) throw new Error(error.message);
  return sortVersions((data ?? []).map(fromRow));
}

/** Save the plan as it is now as the next revision. Throws when the database refuses. */
export async function saveVersion(where: Where, name: string, shapes: FloorMapShape[], existing: readonly PlanVersion[]): Promise<PlanVersion> {
  const rev = nextRev(existing);
  const stored = toStoredShapes(shapes, where.planId);
  if (where.inBrowser) {
    const version = { id: uuidv4(), rev, name, createdAt: new Date().toISOString(), shapes: stored };
    if (!addDraftVersion(where.planId, shapes, version)) throw new Error('browser storage refused');
    return { ...version, planId: where.planId, shapes: fromStoredShapes(stored, where.planId) };
  }
  if (!where.projectId) throw new Error('no project');
  const { data, error } = await table()
    .insert({ plan_id: where.planId, project_id: where.projectId, rev, name, shapes: stored })
    .select(COLUMNS)
    .single();
  if (error || !data) throw new Error(error?.message ?? 'no row');
  return fromRow(data);
}
