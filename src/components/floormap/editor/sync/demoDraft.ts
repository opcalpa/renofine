/**
 * The public demo's drawing, kept in this browser (guest-can-draw, nivå 0).
 *
 * A visitor owns no project, so nothing can be written to the database. Until
 * they give an e-mail address the browser is their storage: ONE key holding
 * the plan they drew on, so a reload or a visit tomorrow brings it back.
 * Every access is guarded — private windows and blocked storage throw.
 */

import { FloorMapShape } from '../../types';
import type { StoredShape } from '../versions/planVersions';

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
  /** Versions she saved of her drawing ("Spara som version"), oldest first. */
  versions?: DraftVersion[];
  /**
   * Her own sheet ("Börja rita"), not the demo flat drawn on. Kept after the first save gives
   * `planId` the plan's id, so the planner keeps calling it "Min ritning" (blind review 22 okt).
   */
  own?: boolean;
}

/** A saved version of the visitor's drawing, stored like the database's floor_plan_versions row. */
export interface DraftVersion {
  id: string;
  rev: string;
  name: string;
  createdAt: string;
  shapes: StoredShape[];
}

const readRaw = (): DemoDraft | null => {
  const raw = localStorage.getItem(KEY);
  return raw ? (JSON.parse(raw) as DemoDraft) : null;
};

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
    // Her saved versions stay with the drawing they are versions of.
    const earlier = readRaw();
    const versions = earlier && (earlier.planId === planId || earlier.planId === null) ? earlier.versions : undefined;
    const draft: DemoDraft = {
      planId,
      savedAt: new Date().toISOString(),
      shapes,
      baseline: Object.fromEntries(baseline),
      ...(versions?.length ? { versions } : {}),
      ...(earlier?.own ? { own: true } : {}),
    };
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Full or blocked storage: the drawing simply lives as long as the tab.
  }
}

/** Whether the planner holds her own sheet rather than the demo flat (see `DemoDraft.own`). */
export function isOwnSheet(): boolean {
  try {
    const draft = readRaw();
    return !!draft && (draft.own === true || (draft.planId === null && Array.isArray(draft.shapes) && draft.shapes.length === 0));
  } catch {
    return false;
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
        : { planId: null, savedAt: new Date().toISOString(), shapes: [], rooms, own: true };
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Blocked storage: the planner opens on the demo as before.
  }
}

const CARRIED_KEY = 'rf:carried-from-stage';

/** The landing page's scene handed its changes on: the planner opening next has nothing to announce. */
export function markCarriedFromStage(): void {
  try {
    sessionStorage.setItem(CARRIED_KEY, '1');
  } catch {
    // Blocked storage: the planner says the drawing is kept, which is true.
  }
}

/** Read once: whether the drawing about to open was just carried from the scene. */
export function takeCarriedFromStage(): boolean {
  try {
    const carried = sessionStorage.getItem(CARRIED_KEY) === '1';
    sessionStorage.removeItem(CARRIED_KEY);
    return carried;
  } catch {
    return false;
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

/** "Börja om" on her own sheet: an empty sheet of her own, never the example flat (ux-rond 13 nov). */
export function startOwnSheetOver(): void {
  try {
    const draft: DemoDraft = { planId: null, savedAt: new Date().toISOString(), shapes: [], own: true };
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Nothing kept: the sheet is empty in this tab anyway.
  }
}

/** The versions the visitor saved of this plan, oldest first. */
export function readDraftVersions(planId: string): DraftVersion[] {
  try {
    const draft = readRaw();
    return draft && (draft.planId === planId || draft.planId === null) && Array.isArray(draft.versions) ? draft.versions : [];
  } catch {
    return [];
  }
}

/**
 * Keep one more version in the draft. The drawing is written with it, so a version saved before
 * anything was drawn still has the plan it is a version of. False when the browser refuses.
 */
export function addDraftVersion(planId: string, shapes: FloorMapShape[], version: DraftVersion): boolean {
  try {
    const versions = [...readDraftVersions(planId), version];
    const draft: DemoDraft = { planId, savedAt: new Date().toISOString(), shapes, baseline: Object.fromEntries(baseline), versions };
    const earlier = readRaw();
    if (earlier?.rooms?.length) draft.rooms = earlier.rooms;
    if (earlier?.own) draft.own = true;
    localStorage.setItem(KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}
