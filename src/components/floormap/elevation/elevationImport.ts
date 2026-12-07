/**
 * An architect's elevation onto the wall that is open in the wall view
 * (BACKLOG `import-elevation-to-wall-view`).
 *
 * The wall is given, so it settles what the sheet alone cannot: which of the
 * sheet's views shows it, and at what scale — the view whose inner width
 * matches the wall's length. Out of the view come the tiled band (the wall
 * face's lower band, as Väggdetaljer sets it) and the cabinets (library
 * objects on the wall, as if dropped there in this view). Positions are mm
 * from the view's left end as seen from the room, which is how both the
 * architect and the wall view draw a wall.
 */
import type { FloorMapShape, WallRelativePosition } from '../types';
import type { PageLines } from '@/lib/vectorPlan/segments';
import type { HatchArea, HatchGrid } from '@/lib/vectorPlan/hatch';
import { findElevations, type ElevationBox, type ElevationView } from '@/lib/vectorPlan/elevations';
import { mmPerUnitForScale } from '@/lib/vectorPlan/scale';
import { getUnifiedObjectById } from '../objectLibrary';
import { buildObjectShape, worldFromWallRelative } from '../editor/objects/objectModel';

/** Scales an elevation sheet is drawn at, most common first. */
const ELEVATION_SCALES = [20, 25, 50, 10] as const;
/** A view fits a wall when their lengths differ by at most this share. */
export const FIT_SHARE = 0.08;

export interface ViewMatch {
  scale: number;
  view: ElevationView;
  /** |view width − wall length| / wall length. */
  off: number;
}

/**
 * The sheet's views at its own scale, the best fit for this wall first.
 *
 * The scale is the sheet's, not the wall's: at the right scale every view is a
 * room's height (a Swedish ceiling is 2.4–2.7 m), at a wrong one the heights
 * are off and a wrong view can happen to match the wall's length. The wall
 * only picks among the views; a sheet from another revision of the room may
 * fit none exactly, and then the closest is offered with the difference said.
 */
export function matchViews(lines: PageLines, floor: { areas: HatchArea[]; grid: HatchGrid }, wallLengthMm: number): ViewMatch[] {
  const sheet = sheetViews(lines, floor);
  if (!sheet) return [];
  return sheet.views.map((view) => ({ scale: sheet.scale, view, off: Math.abs(view.widthMm - wallLengthMm) / wallLengthMm })).sort((a, b) => a.off - b.off);
}

/** The sheet's wall views at the scale where they stand a room high, or null when it has none. */
export function sheetViews(lines: PageLines, floor: { areas: HatchArea[]; grid: HatchGrid }): { scale: number; views: ElevationView[] } | null {
  let best: { scale: number; views: ElevationView[]; score: number } | null = null;
  for (const scale of ELEVATION_SCALES) {
    const views = findElevations(lines.segments, floor.areas, floor.grid, mmPerUnitForScale(scale), lines.arcs);
    if (!views.length) continue;
    const off = views.map((v) => Math.abs(v.heightMm - CEILING_MM)).sort((a, b) => a - b);
    const score = off[Math.floor(off.length / 2)];
    if (!best || score < best.score) best = { scale, views, score };
  }
  return best ? { scale: best.scale, views: best.views } : null;
}

/** A typical ceiling height, mm: what an elevation's height is at its right scale. */
const CEILING_MM = 2600;

type Fitted = Exclude<ElevationBox['kind'], 'worktop'>;

const OBJECT_FOR: Record<Fitted, string> = {
  base: 'base_cabinet',
  wall: 'wall_cabinet',
  tall: 'tall_cabinet',
};

/**
 * A tiled wall is a wet room: the box on the wall is the mirror, the box on the
 * floor the vanity (a base cabinet named so; the library has no vanity yet).
 */
const WET_OBJECT_FOR: Record<Fitted, string> = {
  base: 'base_cabinet',
  wall: 'plumbing_mirror',
  tall: 'tall_cabinet',
};

/**
 * Is this view a wet room's wall? Tiled across most of it from the floor: its
 * boxes are then a mirror and a vanity. A kitchen tiled at one end is not.
 */
export const isWet = (view: ElevationView) => view.tileTopMm !== null && view.tileShare >= WET_SHARE;
const WET_SHARE = 0.5;

/**
 * A floor unit drawn standing a little above the floor stands on its plinth or legs, not in the air: the
 * gap under the box is the plinth (Jossi's AA: 80 mm, "built on site skirting"). Taller than this, a unit is
 * hung on purpose (a vanity), and stays where it was drawn.
 */
export const LIFTED_MAX_MM = 120;

/** Where a floor unit drawn `bottomMm` above the floor stands: on the floor, its gap the plinth. Null = as drawn. */
export function onFloor(bottomMm: number, heightMm: number): { heightMM: number; plinthMM: number } | null {
  const gap = Math.round(bottomMm);
  if (gap < 1 || gap > LIFTED_MAX_MM) return null;
  return { heightMM: Math.round(heightMm + bottomMm), plinthMM: gap };
}

export type HostAt = (
  viewLeftMm: number,
  widthMm: number,
  depthMm: number,
) => { wall: FloorMapShape; distanceFromWallStart: number; perpendicularOffset: number } | null;

/**
 * Library cabinets for the view's boxes of the given kinds, hosted where the
 * view places them. Width, height and how high it hangs are the drawing's;
 * the depth is the library's (an elevation does not show depth).
 */
export function cabinetShapes(
  view: ElevationView,
  kinds: ReadonlySet<ElevationBox['kind']>,
  at: { hostAt: HostAt; planId: string | undefined; roomId?: string; zIndex: number; vanityName?: string },
): FloorMapShape[] {
  let z = at.zIndex;
  return view.boxes.flatMap((box) => {
    if (box.kind === 'worktop' || !kinds.has(box.kind)) return [];
    const def = getUnifiedObjectById((isWet(view) ? WET_OBJECT_FOR : OBJECT_FOR)[box.kind]);
    if (!def) return [];
    const width = box.rightMm - box.leftMm, depth = def.dimensions.depth;
    const host = at.hostAt(box.leftMm, width, depth);
    if (!host) return [];
    // A kitchen's base and tall units stand on the floor, the gap drawn under them their plinth (a wet wall's
    // vanity is hung, and stays where it is drawn).
    const floor = box.kind !== 'wall' && !isWet(view) ? onFloor(box.bottomMm, box.topMm - box.bottomMm) : null;
    const bottom = floor ? 0 : Math.max(0, box.bottomMm);
    const height = floor ? floor.heightMM : box.topMm - box.bottomMm;
    const wallRelative: WallRelativePosition = {
      wallId: host.wall.id,
      distanceFromWallStart: Math.max(0, host.distanceFromWallStart),
      perpendicularOffset: host.perpendicularOffset,
      elevationBottom: bottom,
      width,
      height,
      depth,
    };
    const placed = worldFromWallRelative(wallRelative, host.wall);
    if (!placed) return [];
    const built = buildObjectShape(def, placed.center, placed.rotation, at.planId, wallRelative, ++z);
    const shape: FloorMapShape = {
      ...built,
      ...(isWet(view) && box.kind === 'base' && at.vanityName ? { name: at.vanityName } : {}),
      dimensions3D: { width, height, depth },
      metadata: {
        ...built.metadata,
        placedInElevation: true,
        placementX: placed.center.x,
        placementY: placed.center.y,
        rotation: placed.rotation,
        customWidthMM: Math.round(width),
        elevationHeight: Math.round(height),
        elevationBottom: Math.round(bottom),
        ...(floor ? { plinthMM: floor.plinthMM } : {}),
        depth,
        source: 'vector-pdf-elevation',
      },
      ...(at.roomId ? { roomId: at.roomId } : {}),
    };
    return [shape];
  });
}

export function countBoxes(view: ElevationView): Record<ElevationBox['kind'], number> {
  const n = { base: 0, wall: 0, tall: 0, worktop: 0 };
  for (const b of view.boxes) n[b.kind]++;
  return n;
}
