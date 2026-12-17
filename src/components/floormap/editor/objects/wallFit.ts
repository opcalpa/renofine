/**
 * A thing that fills its wall (Platsbyggd bokhylla, Carl 17 dec: "justera sig i storlek efter den vägg man placerar den
 * mot? bättre lite för liten så får man dra ut den än tvärt om"): set on a wall, it takes the free stretch there, from
 * corner, door, window or unit to the next, and the wall's height, a little short of both so it never goes into them.
 */
import type { FloorMapShape } from '../../types';
import { execute } from '../core/commands';
import { useFloorMapStore } from '../../store';
import { getObjectDef, objectGrammarContext, objectPlacement, worldFromWallRelative } from './objectModel';
import type { BuiltinNiche } from '../../objectLibrary/grammar/types';
import { objectSize, objectSizeUpdates } from './objectSize';
import { freeWallSpan } from './fillToWall';

/** Left free, mm: split between the two ends, and under the ceiling. */
export const FIT_SLACK_MM = 20;
const down10 = (mm: number) => Math.floor(mm / 10) * 10;

/** A passage is this much wider than its door on each side, and this much over it: the door's frame. */
const FRAME_MM = 70;
const OVER_DOOR_MM = 80;

/**
 * Where on its wall and how big the thing fills it; null when it is not on a wall or nothing changes. `overDoors`: it
 * goes on over the doors (Carl 17 dec: "bygga över hyllor över dörrar så att det integreras"), and says where they are.
 */
export function wallFit(shape: FloorMapShape, shapes: FloorMapShape[], overDoors = false): { start: number; width: number; height?: number; doors: { from: number; to: number; top: number }[] } | null {
  const rel = shape.wallRelative;
  const size = objectSize(shape);
  if (!rel?.wallId || !size) return null;
  // Its middle first; standing in a door, the wider free stretch at either of its ends.
  const from = rel.distanceFromWallStart;
  const spans = [from + size.width / 2, from + 50, from + size.width - 50]
    .map((at) => freeWallSpan(shape, shapes, at, overDoors))
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const span = spans.length ? spans.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a)) : null;
  if (!span) return null;
  const width = down10(span.to - span.from - FIT_SLACK_MM);
  if (width < 300) return null;
  const wall = shapes.find((s) => s.id === rel.wallId);
  const room = wall?.heightMM ? down10(wall.heightMM - (size.bottom ?? 0) - FIT_SLACK_MM) : undefined;
  return { start: span.from + (span.to - span.from - width) / 2, width, ...(room && room > 300 ? { height: room } : {}), doors: span.doors };
}

/** Whether a built-in bookcase goes on over a door: it has a passage. */
export const overDoors = (shape: FloorMapShape) => (objectGrammarContext(shape).builtin?.niches ?? []).some((n) => n.kind === 'pass');

/** Fits the thing to its wall (inside the caller's gesture); `over` doors or up to them, with a passage at each. */
export function fitToWall(id: string, over = false): boolean {
  const shapes = useFloorMapStore.getState().shapes;
  const shape = shapes.find((s) => s.id === id);
  const fit = shape ? wallFit(shape, shapes, over) : null;
  const wall = shape?.wallRelative ? shapes.find((s) => s.id === shape.wallRelative!.wallId) : undefined;
  if (!shape?.wallRelative || !fit || !wall) return false;
  const rel = { ...shape.wallRelative, distanceFromWallStart: fit.start };
  const placed = worldFromWallRelative(rel, wall);
  if (placed) execute('object.moveTo', { id, center: placed.center, rotation: placed.rotation, wallRelative: rel });
  const now = useFloorMapStore.getState().shapes;
  const moved = now.find((s) => s.id === id);
  const updates = moved ? objectSizeUpdates(moved, { width: fit.width, ...(fit.height ? { height: fit.height } : {}) }, now, { along: 'start' }) : null;
  if (updates) execute('shape.update', { id, updates });
  // The passages, from the bookcase's own left end: the wall's start side or its end side, as it faces.
  const after = useFloorMapStore.getState().shapes.find((s) => s.id === id);
  if (!after) return true;
  const c = wall.coordinates as { x1: number; y1: number; x2: number; y2: number };
  const r = (objectPlacement(after).rotation * Math.PI) / 180;
  const same = Math.cos(r) * (c.x2 - c.x1) + Math.sin(r) * (c.y2 - c.y1) >= 0;
  const local = (along: number) => (same ? along - fit.start : fit.start + fit.width - along);
  const passes: BuiltinNiche[] = fit.doors.map((d) => ({ kind: 'pass', at: Math.round(local((d.from + d.to) / 2)), width: Math.round(d.to - d.from + 2 * FRAME_MM), heightMM: Math.round(d.top + OVER_DOOR_MM) }));
  const choice = objectGrammarContext(after).builtin ?? {};
  const niches = [...passes, ...(choice.niches ?? []).filter((n) => n.kind !== 'pass')];
  if (getObjectDef(after)?.grammar?.kind !== 'builtin') return true;
  if (!passes.length && !(choice.niches ?? []).some((n) => n.kind === 'pass')) return true;
  execute('shape.update', { id, updates: { metadata: { ...after.metadata, builtin: { ...choice, niches } } } });
  return true;
}

/**
 * The stretches of its wall a built-in bookcase leaves open for a door (its passages), mm from the wall's start, were it
 * to stand at `rel` turned `rotation`: the placement rule lets it stand over a door there.
 */
export function passageSpans(shape: FloorMapShape, rel: NonNullable<FloorMapShape['wallRelative']>, rotation: number, shapes: FloorMapShape[]): [number, number][] {
  const niches = (objectGrammarContext(shape).builtin?.niches ?? []).filter((n) => n.kind === 'pass');
  const width = objectSize(shape)?.width;
  const wall = shapes.find((s) => s.id === rel.wallId);
  const c = wall?.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
  if (!niches.length || !width || typeof c?.x1 !== 'number' || typeof c.x2 !== 'number' || typeof c.y1 !== 'number' || typeof c.y2 !== 'number') return [];
  const r = (rotation * Math.PI) / 180;
  const same = Math.cos(r) * (c.x2 - c.x1) + Math.sin(r) * (c.y2 - c.y1) >= 0;
  const start = rel.distanceFromWallStart;
  return niches.map((n) => {
    const mid = same ? start + n.at : start + width - n.at;
    return [mid - n.width / 2, mid + n.width / 2];
  });
}
