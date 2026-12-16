/**
 * An object's four measurements (width, depth, height, bottom above the
 * floor) read and written the same way from every view: the plan's selection
 * row, the details panel, and later the resize handles.
 *
 * Library objects keep their size in metadata (customWidthMM/customDepthMM,
 * elevationHeight/elevationBottom); a wall-hosted one also mirrors it in
 * wallRelative, which the wall view reads. Older wall-view symbols only have
 * wallRelative. A size change on a wall-hosted object keeps its back on the
 * wall and its start end where it was, and re-derives the plan position, so
 * the plan, the wall view and 3D agree after one undo step.
 */

import { isBoardId } from '../../objectLibrary/boards';
import { FloorMapShape } from '../../types';
import {
  getObjectDef,
  isUnifiedObjectShape,
  objectDimensionsMM,
  objectElevationMM,
  objectFootprintMM,
  objectGrammarContext,
  objectHeightMM,
  objectVerticalUpdates,
  wallEndInsetsMM,
  worldFromWallRelative,
} from './objectModel';
import { worldPerMm } from '../core/units';
import { wallNeighbours } from './objectSnap';
import { plinthHeight, PLINTH_MM } from '../../objectLibrary/grammar/rules';

export interface ObjectSize {
  width: number;
  depth: number | null;
  height: number | null;
  bottom: number | null;
}

/** The smallest size a drag handle stops at, so an object never collapses under the pointer. */
export const MIN_OBJECT_MM = 50;
/** The smallest size you may TYPE: a 3 mm hardboard, a 6 mm plywood (diy-object-is-a-board). */
export const MIN_TYPED_MM = 3;

/**
 * Where a drag handle stops and how far it steps. A board is cut to the centimetre and can be thin (Carl 30 nov:
 * "den kan inte vara smalare än 50mm ?!"): 10 mm steps down to 6 mm. Everything else: 50 mm, as the kitchen's modules.
 * Cmd/Ctrl drags free either way.
 */
export function gripLimits(shape: FloorMapShape | undefined): { min: number; step: number } {
  if (isBoardId(shape?.metadata?.unifiedObjectId as string | undefined)) return { min: 6, step: 10 };
  // A rug is a few millimetres thick (Carl 2 dec: "en matta som inte kan vara tunnare än 5cm?!").
  if (shape && getObjectDef(shape)?.grammar?.kind === 'rug') return { min: MIN_TYPED_MM, step: 10 };
  return { min: MIN_OBJECT_MM, step: 50 };
}

export function objectSize(shape: FloorMapShape): ObjectSize | null {
  if (isUnifiedObjectShape(shape)) {
    const dims = objectDimensionsMM(shape);
    if (!dims) return null;
    return {
      width: dims.width,
      depth: dims.depth,
      height: objectHeightMM(shape),
      bottom: objectElevationMM(shape),
    };
  }
  const rel = shape.wallRelative;
  if (!rel) return null;
  return {
    width: rel.width,
    depth: rel.depth ?? null,
    height: rel.height ?? null,
    bottom: rel.elevationBottom ?? 0,
  };
}

/**
 * Where a wall-hosted object starts after a width change: the end nearer a
 * corner of its wall stays put, so a cabinet in the corner stays in the
 * corner whichever way the wall happens to run.
 */
function anchoredStart(
  rel: NonNullable<FloorMapShape['wallRelative']>,
  width: number,
  shapes: FloorMapShape[]
): number {
  const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
  const c = wall?.coordinates as { x1: number; y1: number; x2: number; y2: number } | undefined;
  if (!c || typeof c.x1 !== 'number') return rel.distanceFromWallStart;
  const wallMm = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / worldPerMm();
  const gapStart = rel.distanceFromWallStart;
  const gapEnd = wallMm - (rel.distanceFromWallStart + rel.width);
  return gapEnd < gapStart ? rel.distanceFromWallStart + rel.width - width : rel.distanceFromWallStart;
}

/**
 * Which edge stays put when the width changes. 'auto' keeps the end nearer a
 * corner (typed widths); a resize handle keeps the edge opposite the one being
 * dragged: 'start'/'end' along the wall for a wall-hosted object, and for a
 * free object the new centre is passed in.
 */
export interface SizeAnchor {
  /** Which part along the wall stays: an end, the middle (Shift on a grip), or the row's choice. */
  along?: 'auto' | 'start' | 'end' | 'middle';
  center?: { x: number; y: number };
}

/**
 * The wall-relative row after a size change: the back stays against the wall
 * whichever side the object stands on. On the wall's − side the stored offset
 * is the FRONT edge, so a deeper object moves its offset out into the room.
 */
function resizedWallRelative(
  rel: NonNullable<FloorMapShape['wallRelative']>,
  width: number,
  depth: number | null,
  shapes: FloorMapShape[],
  along: SizeAnchor['along'] = 'auto'
): NonNullable<FloorMapShape['wallRelative']> {
  const start =
    along === 'start'
      ? rel.distanceFromWallStart
      : along === 'end'
        ? rel.distanceFromWallStart + rel.width - width
        : along === 'middle'
          ? rel.distanceFromWallStart + (rel.width - width) / 2
          : anchoredStart(rel, width, shapes);
  const onMinusSide = rel.perpendicularOffset + rel.depth / 2 < 0;
  return {
    ...rel,
    distanceFromWallStart: start,
    width,
    ...(depth != null
      ? {
          depth,
          perpendicularOffset: onMinusSide ? rel.perpendicularOffset - (depth - rel.depth) : rel.perpendicularOffset,
        }
      : {}),
  };
}

/** The shape updates for new measurements, or null when nothing changes. */
export function objectSizeUpdates(
  shape: FloorMapShape,
  next: Partial<ObjectSize>,
  shapes: FloorMapShape[],
  anchor: SizeAnchor = {}
): Partial<FloorMapShape> | null {
  const current = objectSize(shape);
  if (!current) return null;
  const width = next.width ?? current.width;
  const depth = next.depth ?? current.depth;
  const changedPlan = width !== current.width || (depth != null && depth !== current.depth);
  const changedHeight = next.height != null && next.height !== current.height;
  const changedBottom = next.bottom != null && next.bottom !== current.bottom;
  if (!changedPlan && !changedHeight && !changedBottom) return null;

  if (!isUnifiedObjectShape(shape)) {
    return {
      wallRelative: {
        ...resizedWallRelative(shape.wallRelative!, width, depth, shapes, anchor.along),
        ...(changedHeight ? { height: next.height! } : {}),
        ...(changedBottom ? { elevationBottom: next.bottom! } : {}),
      },
    };
  }

  let updates: Partial<FloorMapShape> = changedHeight || changedBottom
    ? objectVerticalUpdates(shape, {
        ...(changedHeight ? { heightMM: next.height! } : {}),
        ...(changedBottom ? { elevationMM: next.bottom! } : {}),
      })
    : {};
  if (!changedPlan) return updates;

  const metadata = { ...shape.metadata, ...updates.metadata };
  const footprint = objectFootprintMM(shape);
  metadata.customWidthMM = width;
  if (depth != null) metadata.customDepthMM = depth;
  // A drawn outline (an L-shaped sofa) stretches with its bounding box.
  if (footprint && depth != null) {
    const sx = width / current.width;
    const sy = depth / (current.depth || depth);
    metadata.footprint = footprint.map((p) => ({ x: p.x * sx, y: p.y * sy }));
  }
  updates = { ...updates, metadata };

  const rel = updates.wallRelative ?? shape.wallRelative;
  let center = anchor.center ?? null;
  if (rel) {
    const wallRelative = resizedWallRelative(rel, width, depth, shapes, anchor.along);
    updates.wallRelative = wallRelative;
    const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
    center = (wall ? worldFromWallRelative(wallRelative, wall)?.center : null) ?? center;
  }
  if (center) {
    metadata.placementX = center.x;
    metadata.placementY = center.y;
    updates.coordinates = {
      points: [
        { x: center.x, y: center.y },
        { x: center.x + 1, y: center.y + 1 },
      ],
    };
  }
  return updates;
}

/**
 * Where a copy of a wall-hosted object goes: edge to edge beside it on the
 * same wall, at the same height — the next cabinet in the row. Tries the
 * first free slot to the right (past any units or doors already there), then
 * to the left. Null when the wall has no room for it either way.
 */
export function wallNeighbourSlot(
  shape: FloorMapShape,
  shapes: FloorMapShape[]
): NonNullable<FloorMapShape['wallRelative']> | null {
  const rel = shape.wallRelative;
  if (!rel) return null;
  const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
  const c = wall?.coordinates as { x1: number; y1: number; x2: number; y2: number } | undefined;
  if (!c || typeof c.x1 !== 'number') return null;
  const insets = wallEndInsetsMM(wall!, shapes.filter((s) => s.type === 'wall'));
  const wallMm = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / worldPerMm() - insets.end;
  const neighbours = wallNeighbours(shape.id, rel, shapes);
  const EPS = 1;
  const blocker = (start: number) =>
    neighbours.find(
      (r) => r.distanceFromWallStart < start + rel.width - EPS && r.distanceFromWallStart + r.width > start + EPS
    );
  let right = rel.distanceFromWallStart + rel.width;
  for (let b = blocker(right); b && right + rel.width <= wallMm + EPS; b = blocker(right)) {
    right = b.distanceFromWallStart + b.width;
  }
  if (right + rel.width <= wallMm + EPS && !blocker(right)) return { ...rel, distanceFromWallStart: right };
  let left = rel.distanceFromWallStart - rel.width;
  for (let b = blocker(left); b && left >= insets.start - EPS; b = blocker(left)) {
    left = b.distanceFromWallStart - rel.width;
  }
  if (left >= insets.start - EPS && !blocker(left)) return { ...rel, distanceFromWallStart: Math.max(insets.start, left) };
  return null;
}

/** An object the details panel opens for: a library object or a wall-view symbol. */
export function isSizedObject(shape: FloorMapShape): boolean {
  return shape.type !== 'wall' && shape.type !== 'opening' && shape.type !== 'room' && objectSize(shape) != null;
}

/**
 * A new plinth under a floor unit. The carcass has a fixed height (IKEA 80 cm,
 * Marbodal/Vedum ~70–72), so a higher plinth lifts the unit and the worktop on
 * it: the object's height changes by as much as the plinth (Carl 2026-10-13).
 */
export function plinthUpdates(shape: FloorMapShape, plinthMM: number, shapes: FloorMapShape[]): Partial<FloorMapShape> {
  const current = objectSize(shape);
  const ctx = objectGrammarContext(shape);
  // What the body stands on now: its plinth, its legs, or (a row saved before legs) the floor.
  const was = ctx.plinthMM === 0 ? ctx.legsMM ?? 0 : plinthHeight(ctx);
  // "Ben": the body stands on legs as high as what it stood on, so the worktop stays where it was.
  const lift = plinthMM > 0 ? plinthMM : was > 0 ? was : PLINTH_MM;
  const sized = current?.height != null ? objectSizeUpdates(shape, { height: current.height - was + lift }, shapes) : null;
  const metadata: Record<string, unknown> = { ...shape.metadata, ...sized?.metadata, plinthMM };
  if (plinthMM === 0) metadata.legsMM = lift;
  else delete metadata.legsMM;
  return { ...sized, metadata };
}

/**
 * Several units on one wall, copied together (Cmd+D on a run of cabinets):
 * how far along the wall the copy goes so it continues the row edge to edge —
 * after it if there is room, else before it. Null when the selection is not
 * one row on one wall, or the copy would not fit (Cowork CW-F23).
 */
export function wallRowShift(rows: FloorMapShape[], shapes: FloorMapShape[]): number | null {
  const rels = rows.map((s) => s.wallRelative);
  if (rels.length < 2 || rels.some((r) => !r) || new Set(rels.map((r) => r!.wallId)).size !== 1) return null;
  const wall = shapes.find((s) => s.id === rels[0]!.wallId && s.type === 'wall');
  const c = wall?.coordinates as { x1: number; y1: number; x2: number; y2: number } | undefined;
  if (!c || typeof c.x1 !== 'number') return null;
  const insets = wallEndInsetsMM(wall!, shapes.filter((s) => s.type === 'wall'));
  const wallMm = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / worldPerMm() - insets.end;
  const start = Math.min(...rels.map((r) => r!.distanceFromWallStart));
  const end = Math.max(...rels.map((r) => r!.distanceFromWallStart + r!.width));
  const span = end - start;
  const own = new Set(rows.map((s) => s.id));
  const EPS = 1;
  const fits = (shift: number) =>
    rels.every((rel) => {
      const from = rel!.distanceFromWallStart + shift;
      if (from < insets.start - EPS || from + rel!.width > wallMm + EPS) return false;
      return wallNeighbours('', rel!, shapes.filter((s) => !own.has(s.id))).every(
        (n) => n.distanceFromWallStart >= from + rel!.width - EPS || n.distanceFromWallStart + n.width <= from + EPS
      );
    });
  if (fits(span)) return span;
  if (fits(-span)) return -span;
  return null;
}

/**
 * Rund on a table or a rug is a circle (Carl 15 dec: "vårt runda matbord är lite ovalt"): unequal sides meet in the
 * middle, rounded to 50 mm, standing where it stood. An oval is a circle dragged at one side.
 */
/** A plan size as an object carries it before it is placed (a model's own size from the library's search). */
export function sizeMetadata({ width, depth, height }: { width: number; depth: number; height?: number }): Record<string, number> {
  return { customWidthMM: width, customDepthMM: depth, ...(height ? { elevationHeight: height } : {}) };
}

export function roundFormUpdates(shape: FloorMapShape, shapes: FloorMapShape[]): Partial<FloorMapShape> {
  const size = objectSize(shape);
  const metadata = { ...shape.metadata, form: 'round' as const };
  if (!size || Math.abs(size.width - size.depth) < 1) return { metadata };
  const across = Math.round((size.width + size.depth) / 2 / 50) * 50;
  const sized = objectSizeUpdates({ ...shape, metadata }, { width: across, depth: across }, shapes) ?? {};
  return { ...sized, metadata: { ...metadata, ...(sized.metadata ?? {}) } };
}
