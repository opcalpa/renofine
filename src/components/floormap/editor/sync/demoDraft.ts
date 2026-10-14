/**
 * The public demo's drawing, kept in this browser (guest-can-draw, nivå 0).
 *
 * A visitor owns no project, so nothing can be written to the database. Until
 * they give an e-mail address the browser is their storage: ONE key holding
 * the plan they drew on, so a reload or a visit tomorrow brings it back.
 * Every access is guarded — private windows and blocked storage throw.
 */

import { FloorMapShape } from '../../types';

const KEY = 'rf:planner-draft:v1';

export interface DemoDraft {
  planId: string;
  savedAt: string;
  shapes: FloorMapShape[];
  /** The demo's own shapes as first loaded (id → JSON), so a save keeps only the visitor's. */
  baseline?: Record<string, string>;
}

let baseline = new Map<string, string>();

/** The demo as it stood before the visitor touched it — set once per load. */
export function setDemoBaseline(shapes: FloorMapShape[] | Record<string, string>): void {
  baseline = Array.isArray(shapes)
    ? new Map(shapes.map((s) => [s.id, JSON.stringify(s)]))
    : new Map(Object.entries(shapes));
}

export function demoBaseline(): ReadonlyMap<string, string> {
  return baseline;
}

export function readDemoDraft(planId: string): DemoDraft | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as DemoDraft;
    return draft.planId === planId && Array.isArray(draft.shapes) ? draft : null;
  } catch {
    return null;
  }
}

export function writeDemoDraft(planId: string, shapes: FloorMapShape[]): void {
  try {
    const draft: DemoDraft = { planId, savedAt: new Date().toISOString(), shapes, baseline: Object.fromEntries(baseline) };
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Full or blocked storage: the drawing simply lives as long as the tab.
  }
}

export function clearDemoDraft(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
