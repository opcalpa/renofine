/**
 * The placement rule for a whole unit (dom 8 dec, docs/beslut-fable-2026-12-08-placeringens-tre-fragor.md): what moves
 * is what the user sees as one thing, the thing itself, the furniture it belongs to, or all that is selected. The
 * rule answers with one placement per part. Pure: shapes in, parts out; `applySettledUnit` executes it.
 */
import type { FloorMapShape } from '../../types';
import { isUnifiedObjectShape, liesOnFloor, objectPlacement } from './objectModel';
import { applySettled, CARRIES_FROM_MM, settleMove, type MoveIntent, type Settled } from './settleMove';
import { objectSizeUpdates } from './objectSize';
import { clearBoxOf, clearShift, clearanceOthersWithIds, restOnTop, wallClearBoxes, type ClearBox } from './objectClearance';
import { worldPerMm } from '../core/units';
import { execute } from '../core/commands';
import { useFloorMapStore } from '../../store';
import { landedIn, otherRoomAt, setDownAt, withSetDown } from './crossRoom';
import { followLead, isWallUnit } from './followLead';

type Point = { x: number; y: number };
type WallRel = NonNullable<FloorMapShape['wallRelative']>;

export interface UnitIntent extends Omit<MoveIntent, 'shape' | 'skip'> {
  /** The part the hand holds; `target` is where the hand puts its centre. */
  lead: FloorMapShape;
  /** The rest of the unit, moving along with it. */
  members: FloorMapShape[];
}

export interface PartMove {
  id: string;
  center: Point;
  rotation: number;
  wallRelative: WallRel | null;
  /** The underside it comes to rest at (mm), when that changes. */
  bottom?: number;
}

export interface SettledUnit {
  parts: PartMove[];
  attached: boolean;
  guides: Settled['guides'];
  faces: Settled['faces'];
  stoppedBy?: string;
  /** The room the hand took it into (dom 11 dec). */
  movedInto?: string;
  /** The lead's own answer when it moves alone (a fireplace's form rides on it). */
  single?: Settled;
}

export function settleUnit(i: UnitIntent): SettledUnit {
  if (!i.members.length) {
    const lead = settleMove({ ...i, shape: i.lead });
    const part: PartMove = { id: i.lead.id, center: lead.center, rotation: lead.rotation, wallRelative: lead.wallRelative, bottom: lead.bottom };
    return { parts: [part], attached: lead.attached, guides: lead.guides, faces: lead.faces, stoppedBy: lead.stoppedBy, movedInto: lead.movedInto, single: lead };
  }
  // Things on one wall (shelves, their books): the held one by the rule for one thing, the rest follow it, onto another
  // wall too, turned with it (Carl 17 dec).
  if (isWallUnit([i.lead, ...i.members])) {
    // What moves along is not in its way: out of the shapes, since not every step of the rule reads a skip list.
    const skip = new Set(i.members.map((m) => m.id));
    const lead = settleMove({ ...i, shape: i.lead, shapes: i.shapes.filter((s) => !skip.has(s.id)), skip, attached: true });
    const at = objectPlacement(i.lead);
    const from = { center: at.center, rotation: at.rotation, wallRelative: i.lead.wallRelative ?? null };
    const to = { center: lead.center, rotation: lead.rotation, wallRelative: lead.wallRelative };
    // Up or down with it too: a shelf that comes to rest on another keeps its books on it. Every height is written, so
    // a drag settled from where it began (SelectTool.dragUnit) takes back a step that rose.
    const startBottom = clearBoxOf(i.lead)?.bottom ?? 0;
    const bottom = lead.bottom ?? startBottom;
    const parts: PartMove[] = [
      { id: i.lead.id, center: lead.center, rotation: lead.rotation, wallRelative: lead.wallRelative, bottom },
      ...i.members.map((m) => {
        const p = objectPlacement(m);
        const followed = followLead({ id: m.id, center: p.center, rotation: p.rotation, wallRelative: m.wallRelative ?? null }, from, to, i.shapes);
        return { ...followed, bottom: (clearBoxOf(m)?.bottom ?? 0) + bottom - startBottom };
      }),
    ];
    return { parts, attached: lead.attached, guides: lead.guides, faces: lead.faces, stoppedBy: lead.stoppedBy };
  }
  // Rule 6 (dom 11 dec): the hand on another room's floor takes the whole unit there, if it fits there clear of walls.
  const room = i.free || i.noWall ? null : otherRoomAt([i.lead, ...i.members], i.into, i.shapes, i.planId);
  if (room) {
    const from = objectPlacement(i.lead).center;
    const d = { x: i.target.x - from.x, y: i.target.y - from.y };
    const down = (p: FloorMapShape) => {
      const c = objectPlacement(p).center;
      return setDownAt(p, { x: c.x + d.x, y: c.y + d.y });
    };
    const lead = down(i.lead);
    const members = i.members.map(down);
    const shapes = withSetDown(i.shapes, [lead, ...members]);
    const there = settleUnit({ ...i, lead, members, shapes, into: undefined, attached: false });
    const walls = wallClearBoxes(shapes, i.planId);
    const clear = there.parts.every((part) => {
      const box = clearBoxOf(movedShape(shapes.find((s) => s.id === part.id)!, part, shapes));
      return !box || !walls.some((w) => overlaps(box, w));
    });
    if (clear && landedIn(room, there.parts[0].center, shapes, i.planId)) return { ...there, movedInto: room.id };
  }
  const parts = [i.lead, ...i.members];
  const ids = new Set(parts.map((p) => p.id));
  const from = objectPlacement(i.lead).center;
  const want = { x: i.target.x - from.x, y: i.target.y - from.y };
  const step = i.free ? { dx: want.x, dy: want.y, dz: 0 } : settleBox(parts, ids, want, i);
  const ppm = worldPerMm();
  return {
    parts: parts.map((p) => {
      const at = objectPlacement(p);
      const center = { x: at.center.x + step.dx, y: at.center.y + step.dy };
      return {
        id: p.id,
        center,
        rotation: at.rotation,
        wallRelative: stillOnWall(p, step, i.shapes, ppm),
        ...(step.dz ? { bottom: (clearBoxOf(p)?.bottom ?? 0) + step.dz } : {}),
      };
    }),
    attached: false,
    guides: [],
    faces: [],
    stoppedBy: 'stoppedBy' in step ? step.stoppedBy : undefined,
  };
}

/**
 * The unit as one box (L1): the rules for one thing, on the box round all its parts, answered as one step for all.
 * Snap face to face toward the hand, rest on what is under it, never into anything on the way.
 */
function settleBox(parts: FloorMapShape[], ids: ReadonlySet<string>, want: Point, i: UnitIntent): { dx: number; dy: number; dz: number; stoppedBy?: string } {
  const boxes = parts.map(clearBoxOf).filter((b): b is ClearBox => b !== null);
  if (!boxes.length) return { dx: want.x, dy: want.y, dz: 0 };
  const start: ClearBox = {
    minX: Math.min(...boxes.map((b) => b.minX)),
    maxX: Math.max(...boxes.map((b) => b.maxX)),
    minY: Math.min(...boxes.map((b) => b.minY)),
    maxY: Math.max(...boxes.map((b) => b.maxY)),
    bottom: Math.min(...boxes.map((b) => b.bottom)),
    top: Math.max(...boxes.map((b) => b.top)),
  };
  const objects = clearanceOthersWithIds(i.lead, i.shapes, ids);
  const walls = liesOnFloor(i.lead) ? [] : wallClearBoxes(i.shapes, i.planId);
  // What it already stands in (a thing on a shelf, an oven in its housing) neither stops nor pushes it.
  const obstacles = [...objects, ...walls.map((box) => ({ id: 'wall', box }))].filter((o) => !overlaps(start, o.box));

  // 1–2. Face to face with a wall or a neighbour within reach, toward the way the hand goes.
  const snap = faceSnap(shifted(start, want.x, want.y), obstacles.map((o) => o.box), i.reach.edge, i.hand);
  let dx = want.x + snap.x;
  let dy = want.y + snap.y;
  // 4. Rest on what is under it.
  const carriers = objects.map((o) => o.box).filter((o) => o.top >= CARRIES_FROM_MM);
  const rest = restOnTop(shifted(start, dx, dy), carriers);
  const dz = rest - start.bottom;
  const lifted = { ...start, bottom: start.bottom + dz, top: start.top + dz };
  // 3. Never into anything: the first thing on the way stops it, at its face.
  const stop = firstStop(lifted, dx, dy, obstacles.map((o) => o.box));
  if (stop) ({ dx, dy } = stop);
  const out = clearShift(shifted(lifted, dx, dy), obstacles.map((o) => o.box), { dx: -dx, dy: -dy });
  const hit = out.dx || out.dy || stop ? obstacles.find((o) => touches(shifted(lifted, dx + out.dx, dy + out.dy), o.box)) : undefined;
  return { dx: dx + out.dx, dy: dy + out.dy, dz, stoppedBy: hit?.id };
}

const shifted = (b: ClearBox, dx: number, dy: number): ClearBox => ({ ...b, minX: b.minX + dx, maxX: b.maxX + dx, minY: b.minY + dy, maxY: b.maxY + dy });
const overlaps = (a: ClearBox, b: ClearBox): boolean =>
  Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 0.01 &&
  Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > 0.01 &&
  Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom) > 1;
/** Face to face (or a hair inside) in the same height: what it stopped against. */
const touches = (a: ClearBox, b: ClearBox): boolean =>
  Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > -0.05 &&
  Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > -0.05 &&
  Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom) > 1;

/** Per axis, the smallest shift within `reach` that lays one of its faces on a facing face ahead of the hand. */
function faceSnap(box: ClearBox, others: ClearBox[], reach: number, hand?: Point): Point {
  const len = hand ? Math.hypot(hand.x, hand.y) : 0;
  const axis = (a: 'x' | 'y') => {
    const [min, max, oMin, oMax] = a === 'x' ? (['minX', 'maxX', 'minY', 'maxY'] as const) : (['minY', 'maxY', 'minX', 'maxX'] as const);
    const along = len ? (a === 'x' ? hand!.x : hand!.y) / len : 0;
    let best = 0;
    let bestD = reach;
    for (const o of others) {
      if (Math.min(box[oMax], o[oMax]) - Math.max(box[oMin], o[oMin]) <= 0.01) continue;
      if (Math.min(box.top, o.top) - Math.max(box.bottom, o.bottom) <= 1) continue;
      // My far face onto their near face, or my near face onto their far face; never back against the hand.
      for (const [mine, theirs, ahead] of [[box[max], o[min], 1], [box[min], o[max], -1]] as const) {
        if (along * ahead < -0.3) continue;
        const d = theirs - mine;
        if (Math.abs(d) < bestD) {
          bestD = Math.abs(d);
          best = d;
        }
      }
    }
    return best;
  };
  return { x: axis('x'), y: axis('y') };
}

/** Where on the way it first runs into something it was clear of: the step there, or null when the way is clear. */
function firstStop(start: ClearBox, dx: number, dy: number, obstacles: ClearBox[]): { dx: number; dy: number } | null {
  const dist = Math.hypot(dx, dy);
  // Steps of half its smallest side: nothing as thick as a wall slips between two of them.
  const stepLen = Math.max(1e-6, Math.min(start.maxX - start.minX, start.maxY - start.minY) / 2);
  const n = Math.ceil(dist / stepLen);
  for (let k = 1; k < n; k++) {
    const p = { dx: (dx * k) / n, dy: (dy * k) / n };
    if (obstacles.some((o) => overlaps(shifted(start, p.dx, p.dy), o))) return p;
  }
  return null;
}

/** A part on a wall keeps its wall while the step runs along it (a row of base units moved along its wall). */
function stillOnWall(p: FloorMapShape, step: { dx: number; dy: number }, shapes: FloorMapShape[], ppm: number): WallRel | null {
  const rel = p.wallRelative;
  if (!rel?.wallId) return null;
  const w = shapes.find((s) => s.id === rel.wallId)?.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
  if (typeof w?.x1 !== 'number' || typeof w.y1 !== 'number' || typeof w.x2 !== 'number' || typeof w.y2 !== 'number') return null;
  const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
  if (!len) return null;
  const ux = (w.x2 - w.x1) / len;
  const uy = (w.y2 - w.y1) / len;
  const across = Math.abs(step.dx * -uy + step.dy * ux) / ppm;
  if (across > 0.5) return null;
  return { ...rel, distanceFromWallStart: rel.distanceFromWallStart + (step.dx * ux + step.dy * uy) / ppm };
}

/** A part where the rule put it: the same change `object.moveTo` and the bottom update make, without the store. */
export function movedShape(shape: FloorMapShape, part: PartMove, shapes: FloorMapShape[]): FloorMapShape {
  const moved: FloorMapShape = {
    ...shape,
    rotation: part.rotation,
    wallRelative: part.wallRelative ?? undefined,
    coordinates: { points: [{ x: part.center.x, y: part.center.y }, { x: part.center.x + 1, y: part.center.y + 1 }] },
    metadata: { ...shape.metadata, placementX: part.center.x, placementY: part.center.y, rotation: part.rotation },
  };
  if (part.bottom === undefined) return moved;
  const updates = objectSizeUpdates(moved, { bottom: part.bottom }, shapes);
  return updates ? { ...moved, ...updates, metadata: { ...moved.metadata, ...(updates.metadata ?? {}) } } : moved;
}

/** Executes a settled unit inside the caller's gesture (one Ångra). */
export function applySettledUnit(s: SettledUnit): void {
  if (s.single) {
    applySettled(s.parts[0].id, s.single);
    return;
  }
  for (const p of s.parts) {
    execute('object.moveTo', { id: p.id, center: p.center, rotation: p.rotation, wallRelative: p.wallRelative });
    if (p.bottom === undefined) continue;
    const shapes = useFloorMapStore.getState().shapes;
    const moved = shapes.find((x) => x.id === p.id);
    const updates = moved ? objectSizeUpdates(moved, { bottom: p.bottom }, shapes) : null;
    if (updates) execute('shape.update', { id: p.id, updates });
  }
}

/** The copy made in place of `original` (an Alt-drag copies where it stands): same sort, same place, same height. */
export function inPlaceCopy(original: FloorMapShape, copies: readonly string[], shapes: FloorMapShape[]): string | undefined {
  const at = objectPlacement(original).center;
  const bottom = clearBoxOf(original)?.bottom;
  return copies.find((c) => {
    const s = shapes.find((x) => x.id === c);
    if (!s || s.metadata?.unifiedObjectId !== original.metadata?.unifiedObjectId) return false;
    const p = objectPlacement(s).center;
    return Math.hypot(p.x - at.x, p.y - at.y) < 1e-6 && clearBoxOf(s)?.bottom === bottom;
  });
}

/** A standing unit the placement rule moves as one: objects only, none hung on a wall above the floor. */
export function isStandingUnit(shapes: FloorMapShape[]): boolean {
  return shapes.length > 1 && shapes.every((s) => isUnifiedObjectShape(s) && !(s.wallRelative?.wallId && s.wallRelative.elevationBottom > 0));
}

/**
 * A unit turned where it stands (Rotera 90° on a furniture): it never ends in what it was clear of before the turn. A
 * bed cabinet along the wall turned a quarter put its new long side into the wall (blind review 8 dec); it slides out
 * the nearest way, as one. World units.
 */
export function unitTurnShift(before: FloorMapShape[], after: FloorMapShape[], shapes: FloorMapShape[], planId: string | null): Point {
  const union = (parts: FloorMapShape[]): ClearBox | null => {
    const boxes = parts.map(clearBoxOf).filter((b): b is ClearBox => b !== null);
    if (!boxes.length) return null;
    return {
      minX: Math.min(...boxes.map((b) => b.minX)),
      maxX: Math.max(...boxes.map((b) => b.maxX)),
      minY: Math.min(...boxes.map((b) => b.minY)),
      maxY: Math.max(...boxes.map((b) => b.maxY)),
      bottom: Math.min(...boxes.map((b) => b.bottom)),
      top: Math.max(...boxes.map((b) => b.top)),
    };
  };
  const was = union(before);
  const now = union(after);
  if (!was || !now || !before.length) return { x: 0, y: 0 };
  const ids = new Set(before.map((p) => p.id));
  const objects = clearanceOthersWithIds(before[0], shapes, ids).map((o) => o.box);
  const walls = liesOnFloor(before[0]) ? [] : wallClearBoxes(shapes, planId);
  const obstacles = [...objects, ...walls].filter((o) => !overlaps(was, o));
  const out = clearShift(now, obstacles);
  return { x: out.dx, y: out.dy };
}
