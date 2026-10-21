/**
 * A new plinth for a kitchen, as one change (cabinet-plinth-height-and-run):
 *
 * - WHICH units: the selection, the worktop it belongs to (both legs of an L,
 *   both rows of an island) and every unit standing on a plinth along the same
 *   wall. A kitchen wall has one plinth height even where a free-standing
 *   stove or a gap breaks the plinth itself (blind review 21 okt: in the demo
 *   kitchen a pick raised two of four cabinets and the worktop stepped).
 * - WHAT moves with them: the body stands on the plinth, so each unit grows by
 *   the plinth's change (plinthUpdates), and what sits on its worktop — the
 *   sink, the hob — is lifted by as much, or it would sink into the top.
 *
 * Pure: shapes in, one update per shape out, for one transaction.
 */

import type { FloorMapShape } from '../types';
import { getObjectDef, isUnifiedObjectShape } from '../editor/objects/objectModel';
import { objectSize, objectSizeUpdates, plinthUpdates } from '../editor/objects/objectSize';
import { plinthIsChoice } from '../objectLibrary/grammar/rules';

/** Something whose underside lies this close to a unit's top rests on its worktop. */
const RESTS_ON_MM = 60;
/** ...when it is on the unit's side of the wall and over it or edge to edge with it (a hob over a gap in the row). */
const NEAR_MM = 100;

export function hasPlinthChoice(shape: FloorMapShape): boolean {
  const size = objectSize(shape);
  return plinthIsChoice(getObjectDef(shape)?.grammar, size?.height ?? 0, size?.bottom ?? 0);
}

/** The units a plinth pick goes to: the selection, its worktop's units, and the units on a plinth along the same walls. */
export function plinthTargets(selected: string[], worktopIds: string[], shapes: FloorMapShape[]): string[] {
  const walls = new Set(
    selected.map((id) => shapes.find((s) => s.id === id)?.wallRelative?.wallId).filter((w): w is string => !!w)
  );
  const alongWall = shapes.filter((s) => s.wallRelative?.wallId && walls.has(s.wallRelative.wallId)).map((s) => s.id);
  const ids = [...new Set([...selected, ...worktopIds, ...alongWall])];
  return ids.filter((id) => {
    const shape = shapes.find((s) => s.id === id);
    return !!shape && hasPlinthChoice(shape);
  });
}

export interface ShapePatch {
  id: string;
  updates: Partial<FloorMapShape>;
}

/** The updates for `plinthMM` under `targets`: the units, and the sink and hob on their worktop. */
export function plinthRowPatches(targets: string[], plinthMM: number, shapes: FloorMapShape[]): ShapePatch[] {
  const out: ShapePatch[] = [];
  const lifts: { wallId: string; side: number; from: number; to: number; top: number; delta: number }[] = [];
  for (const id of targets) {
    const shape = shapes.find((s) => s.id === id);
    const was = shape ? objectSize(shape) : null;
    if (!shape || !was?.height) continue;
    const updates = plinthUpdates(shape, plinthMM, shapes);
    out.push({ id, updates });
    const rel = shape.wallRelative;
    const nextHeight = updates.wallRelative?.height ?? (updates.metadata?.elevationHeight as number | undefined) ?? was.height;
    const delta = nextHeight - was.height;
    if (rel?.wallId && delta) {
      lifts.push({ wallId: rel.wallId, side: Math.sign(rel.perpendicularOffset), from: rel.distanceFromWallStart, to: rel.distanceFromWallStart + rel.width, top: (was.bottom ?? 0) + was.height, delta });
    }
  }
  const moved = new Set(targets);
  for (const s of shapes) {
    const rel = s.wallRelative;
    if (moved.has(s.id) || !rel?.wallId || !isUnifiedObjectShape(s)) continue;
    const bottom = rel.elevationBottom ?? 0;
    const from = rel.distanceFromWallStart, to = from + rel.width;
    const gap = (l: (typeof lifts)[number]) => Math.max(0, l.from - to, from - l.to);
    const under = lifts
      .filter((l) => l.wallId === rel.wallId && l.side === Math.sign(rel.perpendicularOffset) && Math.abs(bottom - l.top) <= RESTS_ON_MM && gap(l) <= NEAR_MM)
      .sort((a, b) => gap(a) - gap(b))[0];
    if (!under) continue;
    const updates = objectSizeUpdates(s, { bottom: Math.max(0, bottom + under.delta) }, shapes);
    if (updates) out.push({ id: s.id, updates });
  }
  return out;
}
