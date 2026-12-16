/**
 * An oven in the row sits in a base unit (Carl 14 dec: "ugn med separat spishäll ovanpå som läggs in i bänkskivan"):
 * an oven put down on a wall in a row of base units, or under a hob, with no unit there to take it, gets one. The new
 * base unit is as wide as the oven and as high and deep as the unit beside it (on its plinth); the oven goes in at its
 * top, front flush with the row, so it never hangs in the air at its library height. Every path that puts an oven down
 * (the plan, the wall view, "Lägg in där de hör hemma") goes through this, in the same undo step.
 *
 * A unit already there takes the oven itself (housing.ts); a stove, a dishwasher or anything else standing in the
 * place leaves it as it was put.
 */
import type { FloorMapShape } from '../../types';
import { getUnifiedObjectById } from '../../objectLibrary';
import { type Patch, makeUpdatePatch } from '../core/patches';
import { buildObjectShape, getObjectDef, isUnifiedObjectShape, worldFromWallRelative } from './objectModel';
import { objectSize, objectSizeUpdates } from './objectSize';
import { fitIntoHousing } from './housing';

type WallRel = NonNullable<FloorMapShape['wallRelative']>;

/** Units closer than this belong to one row. */
const ROW_GAP_MM = 20;
/** A hob or a sink set into the worktop sits at least this high. */
const COUNTER_FROM_MM = 700;

const plusSide = (r: WallRel) => (r.perpendicularOffset ?? 0) >= 0;

interface Unit {
  shape: FloorMapShape;
  from: number;
  to: number;
  bottom: number;
  height: number;
  depth: number;
}

function unitOf(s: FloorMapShape): Unit | null {
  const r = s.wallRelative;
  const size = objectSize(s);
  if (!r || !size) return null;
  return { shape: s, from: r.distanceFromWallStart, to: r.distanceFromWallStart + size.width, bottom: size.bottom ?? 0, height: size.height ?? 0, depth: size.depth ?? 0 };
}

/** A base unit of the row: a cabinet (or a panelled appliance) standing on the floor at counter height. */
function isBaseUnit(u: Unit): boolean {
  const g = getObjectDef(u.shape)?.grammar;
  const unit = g?.kind === 'cabinet' || (g?.kind === 'appliance' && g.front === 'panel');
  return unit && u.bottom < 50 && u.height >= 700 && u.height <= 950;
}

/** An oven: the built-in appliance with an oven's door. */
export const isOvenShape = (s: FloorMapShape) => {
  const g = getObjectDef(s)?.grammar;
  return g?.kind === 'appliance' && g.front === 'oven';
};

/** A base unit on the floor behind `span` of the thing's wall, as high and deep as `like` (the row's) and on its plinth. */
function newBaseUnit(thing: FloorMapShape, span: { from: number; to: number; depth: number }, like: Unit | undefined, shapes: FloorMapShape[]) {
  const r = thing.wallRelative!;
  const lib = getUnifiedObjectById('base_cabinet')!;
  const height = like?.height || lib.dimensions.height;
  const depth = like?.depth || lib.dimensions.depth;
  const width = span.to - span.from;
  // The back at the wall: on the wall's − side the stored offset is the front edge.
  const minus = r.perpendicularOffset + span.depth / 2 < 0;
  const back = minus ? r.perpendicularOffset + span.depth : r.perpendicularOffset;
  const cabRel: WallRel = { ...r, distanceFromWallStart: span.from, width, depth, height, elevationBottom: 0, perpendicularOffset: minus ? back - depth : back };
  const wall = shapes.find((s) => s.id === r.wallId && s.type === 'wall');
  const at = wall ? worldFromWallRelative(cabRel, wall) : null;
  if (!wall || !at) return null;
  let cabinet = buildObjectShape(lib, at.center, at.rotation, thing.planId, cabRel, Math.max(0, (thing.zIndex ?? 1) - 1));
  if (thing.roomId) cabinet.roomId = thing.roomId;
  const plinth = like?.shape.metadata?.plinthMM;
  if (typeof plinth === 'number') cabinet.metadata = { ...cabinet.metadata, plinthMM: plinth };
  const sized = objectSizeUpdates(cabinet, { width, depth, height, bottom: 0 }, [...shapes, cabinet], { along: 'start' });
  if (sized) cabinet = { ...cabinet, ...sized, metadata: { ...cabinet.metadata, ...sized.metadata } };
  return { cabinet, minus, back, height, depth };
}

const sameFace = (thing: FloorMapShape, shapes: FloorMapShape[]): Unit[] => {
  const r = thing.wallRelative!;
  return shapes
    .filter((s) => s.id !== thing.id && s.type !== 'opening' && s.wallRelative?.wallId === r.wallId && plusSide(s.wallRelative) === plusSide(r) && isUnifiedObjectShape(s))
    .map(unitOf)
    .filter((u): u is Unit => !!u);
};

/** A unit this near the thing's side is its neighbour in the counter: the new unit closes up to it. */
const CLOSE_UP_MM = 150;
/** A hob or a sink is set into a unit at least this wide. */
const MIN_UNIT_MM = 400;

/**
 * The base unit a hob or a sink on the wall lacks: what is set in a counter has a unit under it
 * (docs/placeringsregler.md, rule 4). As wide as the thing, out to its neighbours when they stand close. Null when
 * something already stands there, or when the thing is on no wall.
 */
export function baseUnitUnder(thing: FloorMapShape, shapes: FloorMapShape[]): FloorMapShape | null {
  const me = unitOf(thing);
  if (!me || thing.metadata?.host) return null;
  const onFloor = sameFace(thing, shapes).filter((u) => u.bottom < COUNTER_FROM_MM && u.height >= 300);
  const shared = (u: Unit) => Math.min(u.to, me.to) - Math.max(u.from, me.from);
  if (onFloor.some((u) => shared(u) > 0.3 * (me.to - me.from))) return null;
  const mid = (me.from + me.to) / 2, half = Math.max(me.to - me.from, MIN_UNIT_MM) / 2;
  const left = onFloor.filter((u) => u.to <= mid).sort((a, b) => b.to - a.to)[0];
  const right = onFloor.filter((u) => u.from >= mid).sort((a, b) => a.from - b.from)[0];
  const from = left && left.to > mid - half - CLOSE_UP_MM ? left.to : mid - half;
  const to = right && right.from < mid + half + CLOSE_UP_MM ? right.from : mid + half;
  const bases = onFloor.filter(isBaseUnit);
  const off = (u: Unit) => Math.max(0, u.from - to, from - u.to);
  return newBaseUnit(thing, { from, to, depth: me.depth }, bases.sort((a, b) => off(a) - off(b))[0], shapes)?.cabinet ?? null;
}

/** The base unit an oven at `oven` on the wall should sit in, and the oven's place in it; null when it stays as put. */
export function ovenRowUnit(oven: FloorMapShape, shapes: FloorMapShape[]): { cabinet: FloorMapShape; ovenRel: WallRel; ovenBottom: number } | null {
  const r = oven.wallRelative;
  const me = unitOf(oven);
  if (!r || !me || oven.metadata?.host) return null;
  // Over the worktop (a wall oven at eye height) it is not in the row.
  if (me.bottom + me.height > 1000) return null;
  if (fitIntoHousing(oven.metadata?.unifiedObjectId as string, { ...r, height: me.height, elevationBottom: me.bottom }, shapes, oven.id)) return null;
  const onWall = sameFace(oven, shapes);
  const overlaps = (u: Unit) => Math.min(u.to, me.to) - Math.max(u.from, me.from) > 1;
  // Something standing in the place (a stove, a dishwasher, a unit narrower than the oven): it is not ours to change.
  if (onWall.some((u) => overlaps(u) && u.bottom < COUNTER_FROM_MM)) return null;
  const gap = (u: Unit) => Math.max(0, u.from - me.to, me.from - u.to);
  const bases = onWall.filter(isBaseUnit);
  const beside = bases.filter((u) => gap(u) <= ROW_GAP_MM).sort((a, b) => gap(a) - gap(b));
  const underHob = onWall.some((u) => overlaps(u) && u.bottom >= COUNTER_FROM_MM && u.bottom <= 1000 && getObjectDef(u.shape)?.grammar?.kind === 'hob');
  if (!beside.length && !underHob) return null;

  const like = beside[0] ?? [...bases].sort((a, b) => gap(a) - gap(b))[0];
  const made = newBaseUnit(oven, me, like, shapes);
  if (!made) return null;
  const { cabinet, minus, back, height, depth } = made;
  // The oven at the unit's top, its front flush with the unit's.
  const ovenBottom = Math.max(0, height - me.height);
  const ovenRel: WallRel = { ...r, elevationBottom: ovenBottom, perpendicularOffset: minus ? back - depth : back + depth - me.depth };
  return { cabinet, ovenRel, ovenBottom };
}

/** For the executor: each oven `patches` put down in a row with no unit for it gets its base unit, in the same step. */
export function buildOvenRowPatches(patches: Patch[], shapes: FloorMapShape[]): Patch[] {
  const out: Patch[] = [];
  let now = shapes;
  for (const p of patches) {
    if (p.op !== 'add') continue;
    const oven = now.find((s) => s.id === p.shape.id);
    if (!oven || !isOvenShape(oven)) continue;
    const fit = ovenRowUnit(oven, now);
    if (!fit) continue;
    const wall = now.find((s) => s.id === fit.ovenRel.wallId && s.type === 'wall');
    const at = wall ? worldFromWallRelative(fit.ovenRel, wall) : null;
    if (!at) continue;
    out.push({ op: 'add', shape: fit.cabinet });
    out.push(
      makeUpdatePatch(oven, {
        wallRelative: fit.ovenRel,
        rotation: at.rotation,
        coordinates: { points: [at.center, { x: at.center.x + 1, y: at.center.y + 1 }] },
        metadata: { ...oven.metadata, placementX: at.center.x, placementY: at.center.y, rotation: at.rotation, elevationBottom: fit.ovenBottom },
      }),
    );
    now = [...now, fit.cabinet];
  }
  return out;
}
