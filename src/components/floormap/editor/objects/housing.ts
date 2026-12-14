/**
 * Built-in appliances and the units that house them: the oven in a tall unit,
 * the microwave in a wall cabinet. One rule for every path that puts one
 * there (a click in the wall view, a drag in the wall view, the plan): let go
 * over a unit that can take it, it lands IN that unit, centred across it and
 * at the height it was let go, kept inside. The host pass (objectHost.ts)
 * then records the relation as for any other object in an object.
 *
 * The same rule tells the along-the-wall snap that such a unit is not in the
 * way: the oven may slide into the tall unit beside it instead of stopping at
 * its edge, which is what a neighbour at the same height otherwise does.
 */

import type { FloorMapShape } from '../../types';
import { getUnifiedObjectById, type UnifiedObjectDefinition } from '../../objectLibrary';
import { PLINTH_MM } from '../../objectLibrary/grammar/rules';
import { type Patch, makeUpdatePatch } from '../core/patches';
import { worldPerMm } from '../core/units';
import { buildObjectShape, getObjectDef, isUnifiedObjectShape, objectHeightMM, objectPlacement, worldFromWallRelative } from './objectModel';

/** Within this of the unit's underside or top, the appliance goes flush with it (a microwave under its wall cabinet). */
export const HOUSING_SNAP_MM = 150;
const TOL_MM = 1;

type Rel = NonNullable<FloorMapShape['wallRelative']>;

/** An appliance made to be built into a unit's carcass (not a fridge that stands in the row). */
export function isBuiltInDef(def: UnifiedObjectDefinition | null | undefined): boolean {
  const g = def?.grammar;
  return g?.kind === 'appliance' && (g.front === 'oven' || g.front === 'microwave');
}

/** A cabinet carcass that can take a built-in appliance of `w` × `h` mm. */
function houses(unit: FloorMapShape, w: number, h: number): boolean {
  if (!isUnifiedObjectShape(unit) || !unit.wallRelative) return false;
  if (getObjectDef(unit)?.grammar?.kind !== 'cabinet') return false;
  const uh = objectHeightMM(unit) ?? unit.wallRelative.height;
  return unit.wallRelative.width >= w - TOL_MM && uh > h + TOL_MM;
}

const sameFace = (a: Rel, b: Rel) => (a.perpendicularOffset ?? 0) >= 0 === (b.perpendicularOffset ?? 0) >= 0;

/**
 * The units on `rel`'s wall that could house `defId` (sized `rel`): the
 * along-the-wall snap lets the appliance pass into them.
 */
export function housingUnits(selfId: string, rel: Rel, shapes: FloorMapShape[]): Set<string> {
  const self = shapes.find((s) => s.id === selfId);
  const def = self ? getObjectDef(self) : null;
  if (!isBuiltInDef(def)) return new Set();
  const h = rel.height;
  return new Set(
    shapes
      .filter((s) => s.id !== selfId && s.wallRelative?.wallId === rel.wallId && sameFace(s.wallRelative, rel) && houses(s, rel.width, h))
      .map((s) => s.id),
  );
}

/**
 * Where a built-in appliance let go at `rel` (on its wall, in the wall's own
 * direction) goes: into the unit under its centre, centred across it, its
 * underside kept inside the unit and flush with the unit's underside or top
 * when it is let go close to either. Null when it is not a built-in or there
 * is no unit under it that can take it: then it stays where it was let go.
 */
export function fitIntoHousing(
  definitionId: string | undefined,
  rel: Rel,
  shapes: FloorMapShape[],
  selfId?: string,
): { hostId: string; distanceFromWallStart: number; elevationBottom: number } | null {
  const def = definitionId ? getUnifiedObjectById(definitionId) : null;
  if (!def || !isBuiltInDef(def)) return null;
  const w = rel.width;
  const h = rel.height;
  const cx = rel.distanceFromWallStart + w / 2;
  const cy = (rel.elevationBottom ?? 0) + h / 2;
  let best: { unit: FloorMapShape; area: number } | null = null;
  for (const s of shapes) {
    const r = s.wallRelative;
    if (s.id === selfId || !r || r.wallId !== rel.wallId || !sameFace(r, rel) || !houses(s, w, h)) continue;
    const uh = objectHeightMM(s) ?? r.height;
    const bottom = r.elevationBottom ?? 0;
    if (cx < r.distanceFromWallStart || cx > r.distanceFromWallStart + r.width || cy < bottom || cy > bottom + uh) continue;
    const area = r.width * uh;
    if (!best || area < best.area) best = { unit: s, area };
  }
  if (!best) return null;
  const r = best.unit.wallRelative!;
  const uh = objectHeightMM(best.unit) ?? r.height;
  // A unit standing on the floor has its plinth below the carcass: nothing is built into that.
  const unitBottom = r.elevationBottom ?? 0;
  const ownPlinth = best.unit.metadata?.plinthMM;
  const legs = best.unit.metadata?.legsMM;
  // On legs ("Ben") the carcass starts as high as the legs, as on a plinth.
  const plinth = typeof ownPlinth === 'number' ? (ownPlinth === 0 && typeof legs === 'number' ? legs : ownPlinth) : PLINTH_MM;
  const lo = unitBottom + (unitBottom < TOL_MM ? plinth : 0);
  const hi = unitBottom + uh - h;
  let bottom = Math.max(lo, Math.min(hi, rel.elevationBottom ?? lo));
  // Close to both (a base unit has room for an oven and little more): the top, under the worktop, as kitchens build it.
  if (hi - bottom < HOUSING_SNAP_MM) bottom = hi;
  else if (bottom - lo < HOUSING_SNAP_MM) bottom = lo;
  return {
    hostId: best.unit.id,
    distanceFromWallStart: r.distanceFromWallStart + (r.width - w) / 2,
    elevationBottom: Math.round(bottom),
  };
}

interface InUnit {
  /** Centre along the unit, mm from its left end; default its middle. */
  centreMM?: number;
  /** From the unit's front, mm (0 = flush with it). */
  setbackMM?: number;
  /** At the wall behind the unit instead of at its front. */
  atWall?: boolean;
}

/**
 * Where `def` sits in `unit`: centred across it (or at `centreMM` along it),
 * its front flush with the unit's (or set back, or at the wall), its underside
 * at `bottomMM`.
 */
function relInUnit(unit: FloorMapShape, def: UnifiedObjectDefinition, bottomMM: number, at: InUnit = {}): Rel {
  const r = unit.wallRelative!;
  const { width, height, depth } = def.dimensions;
  const unitDepth = r.depth ?? depth;
  // On the room's side of the wall the offset is the back (at the wall face); on the other, the front.
  const roomSide = (r.perpendicularOffset ?? 0) >= 0;
  const fromBack = at.atWall ? 0 : Math.max(0, unitDepth - depth - (at.setbackMM ?? 0));
  const perpendicularOffset = roomSide ? r.perpendicularOffset + fromBack : r.perpendicularOffset + unitDepth - depth - fromBack;
  return {
    wallId: r.wallId,
    distanceFromWallStart: r.distanceFromWallStart + (at.centreMM ?? r.width / 2) - width / 2,
    perpendicularOffset,
    elevationBottom: bottomMM,
    width,
    height,
    depth,
  };
}

/** An oven goes this high in a tall unit on the floor when nothing says where (the standard; Högskåp för inbyggd ugn). */
export const OVEN_IN_TALL_MM = 800;

/**
 * The plan's half of the rule: a built-in dropped or clicked onto a unit that
 * can take it, seen from above, goes into that unit on its wall. In a tall
 * unit on the floor it goes at the standard oven height, in a base unit at its
 * top (under the worktop), else at its own height kept inside. Null when there is no such unit under the point.
 */
export function placeInHousingAt(
  definitionId: string,
  world: { x: number; y: number },
  shapes: FloorMapShape[],
  planId: string | null,
): { center: { x: number; y: number }; rotation: number; wallRelative: Rel } | null {
  const def = getUnifiedObjectById(definitionId);
  if (!def || !isBuiltInDef(def)) return null;
  const ppm = worldPerMm();
  const { width, height } = def.dimensions;
  for (const unit of shapes) {
    const r = unit.wallRelative;
    if (!r || (planId && unit.planId && unit.planId !== planId) || !houses(unit, width, height)) continue;
    const { center, rotation } = objectPlacement(unit);
    const rad = (rotation * Math.PI) / 180;
    const dx = (world.x - center.x) / ppm;
    const dy = (world.y - center.y) / ppm;
    const along = dx * Math.cos(rad) + dy * Math.sin(rad);
    const across = -dx * Math.sin(rad) + dy * Math.cos(rad);
    if (Math.abs(along) > r.width / 2 || Math.abs(across) > (r.depth ?? 600) / 2) continue;
    const wall = shapes.find((s) => s.id === r.wallId);
    if (!wall) continue;
    const uh = objectHeightMM(unit) ?? r.height;
    const tallOnFloor = (r.elevationBottom ?? 0) < TOL_MM && uh >= OVEN_IN_TALL_MM + height + PLINTH_MM;
    // In a base unit on the floor the oven goes at its top, under the worktop, as kitchens build it.
    const baseOnFloor = !tallOnFloor && (r.elevationBottom ?? 0) < TOL_MM;
    const wanted = tallOnFloor ? OVEN_IN_TALL_MM : baseOnFloor ? uh - height : def.wallBehavior.defaultElevationMM;
    const rel = relInUnit(unit, def, wanted);
    const fit = fitIntoHousing(definitionId, rel, shapes);
    const placed = fit ? { ...rel, distanceFromWallStart: fit.distanceFromWallStart, elevationBottom: fit.elevationBottom } : rel;
    const at = worldFromWallRelative(placed, wall);
    if (at) return { center: at.center, rotation: at.rotation, wallRelative: placed };
  }
  return null;
}

/** The unit `patch` brings into being as a type with a built-in appliance (placed, or turned into it), or null. */
function newHousingOf(patch: Patch, shapes: FloorMapShape[]): FloorMapShape | null {
  let id: string | null = null;
  if (patch.op === 'add') id = patch.shape.id;
  else if (patch.op === 'update') {
    const was = (patch.before.metadata as { unifiedObjectId?: unknown } | undefined)?.unifiedObjectId;
    const now = (patch.after.metadata as { unifiedObjectId?: unknown } | undefined)?.unifiedObjectId;
    if (now !== undefined && now !== was) id = patch.id;
  }
  const unit = id ? shapes.find((s) => s.id === id) : undefined;
  return unit && isUnifiedObjectShape(unit) && getObjectDef(unit)?.builtIn && unit.wallRelative ? unit : null;
}

/**
 * The appliances that come with a unit made for them: a "Högskåp för inbyggd
 * ugn" placed (or a tall unit turned into one) gets its oven, centred and at
 * the type's height, in the same undo step. One it already holds is kept.
 */
export function buildBuiltInPatches(patches: Patch[], shapes: FloorMapShape[]): Patch[] {
  const out: Patch[] = [];
  for (const p of patches) {
    const unit = newHousingOf(p, shapes);
    if (!unit) continue;
    const want = getObjectDef(unit)!.builtIn!;
    const def = getUnifiedObjectById(want.definitionId);
    const wall = shapes.find((s) => s.id === unit.wallRelative!.wallId);
    if (!def || !wall) continue;
    const holds = shapes.some((s) => s.metadata?.unifiedObjectId === want.definitionId && (s.metadata?.host as { id?: string } | undefined)?.id === unit.id);
    if (holds) continue;
    // Two basins in a double vanity: one over the middle of each half.
    const n = Math.max(1, Math.round(want.count ?? 1));
    const unitW = unit.wallRelative!.width;
    for (let i = 0; i < n; i++) {
      const rel = relInUnit(unit, def, (unit.wallRelative!.elevationBottom ?? 0) + want.bottomMM, {
        centreMM: (unitW * (i + 0.5)) / n,
        setbackMM: want.frontSetbackMM,
        atWall: want.atWall,
      });
      const at = worldFromWallRelative(rel, wall);
      if (!at) continue;
      const child = buildObjectShape(def, at.center, at.rotation, unit.planId, rel, (unit.zIndex ?? 0) + 1);
      if (unit.roomId) child.roomId = unit.roomId;
      out.push({ op: 'add', shape: child });
    }
  }
  return out;
}

/** The cabinet `patch` puts down or moves on a wall, or null. */
function placedUnitOf(patch: Patch, shapes: FloorMapShape[]): FloorMapShape | null {
  const id = patch.op === 'add' ? patch.shape.id : patch.op === 'update' && patch.after.wallRelative ? patch.id : null;
  const unit = id ? shapes.find((s) => s.id === id) : undefined;
  return unit && isUnifiedObjectShape(unit) && unit.wallRelative && getObjectDef(unit)?.grammar?.kind === 'cabinet' ? unit : null;
}

/**
 * The other order of the same rule: a cabinet put down (or moved) over a
 * built-in appliance that stands loose on the wall pulls it in. Hang a wall
 * cabinet where the microwave already is and the microwave goes into it,
 * instead of the two overlapping. Only appliances with no host yet, whose
 * centre the cabinet covers; one already in another unit stays there.
 */
export function buildPullInPatches(patches: Patch[], shapes: FloorMapShape[]): Patch[] {
  const out: Patch[] = [];
  const moved = new Set<string>();
  for (const p of patches) {
    const unit = placedUnitOf(p, shapes);
    // A unit that comes with its own appliance, or already holds one, takes no second.
    if (!unit || getObjectDef(unit)?.builtIn || shapes.some((s) => (s.metadata?.host as { id?: string } | undefined)?.id === unit.id)) continue;
    const wall = shapes.find((s) => s.id === unit.wallRelative!.wallId);
    if (!wall) continue;
    for (const child of shapes) {
      const r = child.wallRelative;
      if (child.id === unit.id || moved.has(child.id) || !r || r.wallId !== unit.wallRelative!.wallId || child.metadata?.host) continue;
      const defId = child.metadata?.unifiedObjectId as string | undefined;
      if (!isBuiltInDef(getObjectDef(child))) continue;
      const fit = fitIntoHousing(defId, r, [unit], child.id);
      if (!fit) continue;
      const rel = { ...r, distanceFromWallStart: fit.distanceFromWallStart, elevationBottom: fit.elevationBottom };
      const at = worldFromWallRelative(rel, wall);
      if (!at) continue;
      moved.add(child.id);
      out.push(
        makeUpdatePatch(child, {
          wallRelative: rel,
          rotation: at.rotation,
          coordinates: { points: [at.center, { x: at.center.x + 1, y: at.center.y + 1 }] },
          metadata: { ...child.metadata, placementX: at.center.x, placementY: at.center.y, rotation: at.rotation, elevationBottom: fit.elevationBottom },
        }),
      );
    }
  }
  return out;
}
