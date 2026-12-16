/**
 * "Tidigare" on what is selected (Carl 16 dec: "ifall man markerar ett särskilt objekt, efter massa ändringar på olika
 * objekt, ska jag kunna backa version av just det objektet"). The steps Ångra holds are read for the selected parts
 * alone: each step that changed one of them gives the state it had before that step, and going back to it changes those
 * parts only, as one new step. Ångra itself is untouched, and what else was drawn since stays as it is.
 *
 * A wall goes back with the walls that moved with it in the same steps, so its corners hold; doors, windows and rooms
 * follow it the way they follow any wall (executor.ts). Pure: the history is passed in.
 *
 * The history is the open drawing's (Ångra's 100 steps, emptied when the plan is loaded): what is older lives in the
 * saved versions (BACKLOG earlier-includes-versions).
 */
import type { FloorMapShape } from '../../types';
import type { HistoryEntry } from '../core/executor';
import { makeUpdatePatch, type Patch } from '../core/patches';

/** Fields a later pass derives from others (an opening's world coordinates from its wall): changing them is no step of the part's. */
const DERIVED: Partial<Record<FloorMapShape['type'], string[]>> = { opening: ['coordinates'] };

const ownKeys = (shape: Pick<FloorMapShape, 'type'>, keys: string[]) => keys.filter((k) => !(DERIVED[shape.type] ?? []).includes(k));

export interface EarlierStep {
  /** Index in the history (oldest first). */
  index: number;
  /** The step's own name ("Ändra", "Flytta"). */
  label: string;
  /** How many steps ago, counted from the latest (1 = the latest). */
  stepsAgo: number;
  /** The selected parts as they were before this step, by id. */
  before: Map<string, FloorMapShape>;
  /** How many of the selected parts the step changed. */
  changed: number;
}

/** A part as it was before the history entry `index`, or null when it did not yet exist. */
function stateBefore(now: FloorMapShape, history: readonly HistoryEntry[], index: number): FloorMapShape | null {
  let shape: FloorMapShape | null = now;
  for (let i = history.length - 1; i >= index; i--) {
    const patches = history[i].patches;
    for (let j = patches.length - 1; j >= 0; j--) {
      const p = patches[j];
      if (p.op === 'update' && p.id === now.id && shape) shape = { ...shape, ...p.before };
      else if (p.op === 'add' && p.shape.id === now.id) shape = null;
      else if (p.op === 'remove' && p.shape.id === now.id) shape = p.shape;
    }
  }
  return shape;
}

/** The keys of `id` a history entry changed itself (not only derived ones). */
function keysChanged(entry: HistoryEntry, shape: FloorMapShape): string[] {
  const keys = new Set<string>();
  for (const p of entry.patches) if (p.op === 'update' && p.id === shape.id) for (const k of Object.keys(p.after)) keys.add(k);
  return ownKeys(shape, [...keys]);
}

/** A field of a part by name. */
const field = (s: FloorMapShape, k: string): unknown => (s as unknown as Record<string, unknown>)[k];

const sameState = (a: FloorMapShape, b: FloorMapShape, keys: string[]) => keys.every((k) => JSON.stringify(field(a, k)) === JSON.stringify(field(b, k)));

/**
 * The selected parts' earlier states, latest step first: one per step that changed one of them, from the step that
 * made them (a part drawn in the history has no state before it). A step that only gave a part back a state it already
 * had further up the list is left out.
 */
export function earlierSteps(selected: FloorMapShape[], history: readonly HistoryEntry[]): EarlierStep[] {
  if (!selected.length) return [];
  const steps: EarlierStep[] = [];
  const born = new Map<string, number>();
  for (const s of selected) {
    const i = history.findIndex((e) => e.patches.some((p) => p.op === 'add' && p.shape.id === s.id));
    if (i >= 0) born.set(s.id, i);
  }
  for (let i = history.length - 1; i >= 0; i--) {
    const before = new Map<string, FloorMapShape>();
    let changed = 0;
    for (const s of selected) {
      if ((born.get(s.id) ?? -1) >= i) continue;
      const keys = keysChanged(history[i], s);
      if (!keys.length) continue;
      const was = stateBefore(s, history, i);
      if (!was) continue;
      changed += 1;
      before.set(s.id, was);
    }
    if (!changed) continue;
    for (const s of selected) if (!before.has(s.id)) {
      const was = stateBefore(s, history, i);
      if (was) before.set(s.id, was);
    }
    steps.push({ index: i, label: history[i].label, stepsAgo: history.length - i, before, changed });
  }
  // Leave out a state equal to the one now, or to one already listed (moved there and back).
  const seen: Map<string, FloorMapShape>[] = [new Map(selected.map((s) => [s.id, s]))];
  return steps.filter((step) => {
    const keysOf = (id: string) => {
      const s = selected.find((x) => x.id === id)!;
      return ownKeys(s, Object.keys({ ...s, ...step.before.get(id) }));
    };
    const repeat = seen.some((m) => [...step.before].every(([id, was]) => m.has(id) && sameState(m.get(id)!, was, keysOf(id))));
    if (!repeat) seen.push(step.before);
    return !repeat;
  });
}

/**
 * Going back to `step`: each selected part gets the fields the steps since have changed, as they were. A selected wall
 * brings the walls that moved with it in those steps, back to where they were then, so its corners hold.
 */
export function earlierPatches(step: EarlierStep, selected: FloorMapShape[], shapes: FloorMapShape[], history: readonly HistoryEntry[]): { patches: Patch[]; alongIds: string[] } {
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const since = history.slice(step.index);
  const patches: Patch[] = [];
  const back = (now: FloorMapShape, was: FloorMapShape, entries: readonly HistoryEntry[]) => {
    const keys = new Set<string>();
    for (const e of entries) for (const k of keysChanged(e, now)) keys.add(k);
    const updates: Record<string, unknown> = {};
    for (const k of keys) updates[k] = field(was, k);
    if (keys.size) patches.push(makeUpdatePatch(now, updates as Partial<FloorMapShape>));
  };
  const ids = new Set(selected.map((s) => s.id));
  for (const s of selected) {
    const now = byId.get(s.id);
    const was = step.before.get(s.id);
    if (now && was) back(now, was, since);
  }
  // The walls that moved with a selected wall, in the steps that moved it.
  const alongIds: string[] = [];
  const walls = selected.filter((s) => s.type === 'wall');
  if (walls.length) {
    const shared = since.filter((e) => walls.some((w) => keysChanged(e, w).includes('coordinates')));
    const along = new Set<string>();
    for (const e of shared) for (const p of e.patches) if (p.op === 'update' && !ids.has(p.id) && 'coordinates' in p.after && byId.get(p.id)?.type === 'wall') along.add(p.id);
    for (const id of along) {
      const now = byId.get(id)!;
      const was = stateBefore(now, history, step.index);
      if (!was) continue;
      back(now, was, shared);
      alongIds.push(id);
    }
  }
  return { patches, alongIds };
}
