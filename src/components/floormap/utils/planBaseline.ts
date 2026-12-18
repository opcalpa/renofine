/**
 * What this session last saw of each plan in the database, so a save writes
 * only its own changes.
 *
 * Saving used to write the whole plan: every shape upserted, and every row in
 * the database that this session did not have deleted. Two tabs (or the
 * homeowner and the builder) on one plan then erased each other — the door
 * one added was deleted by the other's next autosave, and an edit was undone
 * by the other's stale copy of the same shape.
 *
 * With a baseline a save sends the shapes that differ from it (new or
 * changed) and deletes only the ones that were in it and are gone now — never
 * a row this session has not seen. Without one (a plan saved without being
 * loaded first) the caller falls back to the full write.
 */
import type { FloorMapShape } from '../types';
import { shapeToRow } from './shapeRow';

const baselines = new Map<string, Map<string, string>>();

/** JSON with object keys sorted: the same shape built in another key order is the same save. */
const stableJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
};

/** A shape's saved form, without the ids the row adds (they never differ within a plan). */
const signature = (shape: FloorMapShape) => stableJson(shapeToRow(shape, '', ''));

/** Remember the plan as it now stands in the database (after a load or a successful save). */
export function setPlanBaseline(planId: string, shapes: FloorMapShape[]): void {
  baselines.set(planId, new Map(shapes.map((s) => [s.id, signature(s)])));
}

/** The baseline as plain data (id → signature), or null when this session never saw the database's copy. */
export function planBaselineSnapshot(planId: string): Record<string, string> | null {
  const base = baselines.get(planId);
  return base ? Object.fromEntries(base) : null;
}

/** A shape's signature, as the baseline keeps it. */
export const shapeSignature = (shape: FloorMapShape): string => signature(shape);

export function clearPlanBaseline(planId: string): void {
  baselines.delete(planId);
}

export interface PlanDiff {
  /** New or changed since the baseline. */
  upsert: FloorMapShape[];
  /** In the baseline, removed in this session. */
  deleteIds: string[];
}

/** This session's changes to the plan, or null when there is no baseline to compare with. */
export function planDiff(planId: string, shapes: FloorMapShape[]): PlanDiff | null {
  const base = baselines.get(planId);
  if (!base) return null;
  const upsert = shapes.filter((s) => base.get(s.id) !== signature(s));
  const present = new Set(shapes.map((s) => s.id));
  const deleteIds = [...base.keys()].filter((id) => !present.has(id));
  return { upsert, deleteIds };
}
