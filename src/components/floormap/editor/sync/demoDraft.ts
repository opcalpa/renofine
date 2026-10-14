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
    const draft: DemoDraft = { planId, savedAt: new Date().toISOString(), shapes };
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
