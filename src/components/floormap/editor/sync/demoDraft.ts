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

/** A room the visitor described in the guide, to be drawn for her the next time the planner opens. */
export interface DraftRoom {
  name: string;
  /** Inside measures, mm. */
  widthMm: number;
  depthMm: number;
}

export interface DemoDraft {
  /** null: her own sheet, not drawn on yet; it takes the plan it first opens on. */
  planId: string | null;
  savedAt: string;
  shapes: FloorMapShape[];
  /** The demo's own shapes as first loaded (id → JSON), so a save keeps only the visitor's. */
  baseline?: Record<string, string>;
  /** Rooms from the guide still to be drawn (F205); gone once they are on the plan. */
  rooms?: DraftRoom[];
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
    return (draft.planId === planId || draft.planId === null) && Array.isArray(draft.shapes) ? draft : null;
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

/**
 * The guide's way into the planner (guest-can-draw steg 7, F205): her rooms wait in the same key as
 * everything she draws, and the planner draws them when it opens. What she drew before stays: the
 * rooms are added beside it. Without an earlier drawing she starts on her own sheet, not the demo flat.
 */
export function queueDraftRooms(rooms: DraftRoom[]): void {
  try {
    const raw = localStorage.getItem(KEY);
    const earlier = raw ? (JSON.parse(raw) as DemoDraft) : null;
    const draft: DemoDraft =
      earlier && Array.isArray(earlier.shapes)
        ? { ...earlier, rooms }
        : { planId: null, savedAt: new Date().toISOString(), shapes: [], rooms };
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Blocked storage: the planner opens on the demo as before.
  }
}

/** Whether this browser holds a drawing (or rooms waiting to be drawn) for the visitor. */
export function hasDemoDraft(): boolean {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

export function clearDemoDraft(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
