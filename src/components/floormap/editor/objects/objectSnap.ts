/**
 * Object-to-object snapping and the blue distance guides (SmartDraw pattern).
 *
 * Wall-hosted objects live on a line: along their wall an edge snaps to the
 * next unit's edge or to the face of the wall at the corner, and the guides
 * read the gap to whatever is beside each end ("120 mm" to the fridge, "0"
 * means flush and is not drawn). Free objects snap their box edges to other
 * objects' edges and to wall faces, with a guide to the nearest thing in each
 * direction — "how far is the sofa from the wall" answered while dragging.
 *
 * Everything is mm on the wall line and world units on the plan; the caller
 * passes the snap threshold already converted (a fixed number of screen px).
 */

import { FloorMapShape } from '../../types';
import { SnapGuideLine } from '../state/uiStore';
import { worldPerMm } from '../core/units';
import { objectSize } from './objectSize';
import { isBoardId } from '../../objectLibrary/boards';
import { isBoundary } from '../../utils/wallKind';
import { wallPieces } from '../geometry/wallPassages';
import { housingUnits } from './housing';
import { deskReachAlong } from './deskReach';
import { useFloorMapStore } from '../../store';
import {
  Point,
  getObjectDef,
  isUnifiedObjectShape,
  objectFootprintWorld,
  objectPlacement,
  wallEndInsetsMM,
  wallHalfThicknessMM,
} from './objectModel';

type WallRel = NonNullable<FloorMapShape['wallRelative']>;
type Line = { x1: number; y1: number; x2: number; y2: number };

const fmt = (mm: number) => `${Math.round(mm).toLocaleString('sv-SE')} mm`;

/** Vertical band an opening occupies, mm: a door the full height, a window from its sill. */
const DOOR_HEIGHT_MM = 2100;
const WINDOW_SILL_MM = 900;
const WINDOW_HEIGHT_MM = 1200;

/**
 * Doors and windows on a wall as if they were wall-relative rows, so a cabinet
 * row stops at the door frame and reads "120 mm" to it. v2 openings keep
 * their place as a 0–1 position along the wall plus a width in mm.
 */
function openingsAsRows(wallId: string, shapes: FloorMapShape[]): WallRel[] {
  const wall = shapes.find((s) => s.id === wallId && s.type === 'wall');
  const c = wall?.coordinates as Line | undefined;
  if (!wall || typeof c?.x1 !== 'number') return [];
  const lengthMm = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / worldPerMm();
  return shapes
    .filter((s) => s.type === 'opening' && s.parentWallId === wallId)
    .map((o) => {
      const width = (o.metadata?.widthMM as number) ?? 900;
      const isWindow = o.openingKind === 'window';
      const bottom = isWindow ? ((o.metadata?.sillHeightMM as number) ?? WINDOW_SILL_MM) : 0;
      const height = (o.metadata?.heightMM as number) || (isWindow ? WINDOW_HEIGHT_MM : DOOR_HEIGHT_MM);
      return {
        wallId,
        distanceFromWallStart: (o.positionOnWall ?? 0.5) * lengthMm - width / 2,
        perpendicularOffset: 0,
        width,
        depth: 0,
        height,
        elevationBottom: bottom,
      };
    });
}

/** Deeper than this from the wall's face is standing before the wall; this or less sits on it. */
export const FLAT_ON_WALL_MM = 50;

/** How near (mm) an object's edge must come to a neighbour or a wall end along a wall to snap to it, in every view. */
export const EDGE_SNAP_MM = 60;

export function flatOnWall(shape: FloorMapShape | undefined, rel: WallRel | undefined): boolean {
  const c = shape?.objectCategory as string | undefined;
  if (c === 'electrical_outlet' || c === 'electrical_switch') return true;
  // A board is thin but stands like a unit: it meets the cupboard beside it, never passes into it (Carl 1 dec).
  if (isBoardId(shape?.metadata?.unifiedObjectId as string | undefined)) return false;
  return !!rel && rel.depth <= FLAT_ON_WALL_MM;
}

/**
 * What else stands on the same wall at the object's height, on the same face:
 * other units and the openings (which go through both faces). An upper
 * cabinet does not block a base unit, and a base unit passes under a window
 * but not through a door.
 */
/**
 * The thing being placed from the library, before it is in the plan: what the along-wall snap and the neighbours are
 * told, so a built-in bookcase it goes into is no neighbour to stop at (builtinAround.ts).
 */
export const placingShape = (definitionId: string, rel: WallRel): FloorMapShape =>
  ({ id: '', type: 'freehand', coordinates: { points: [] }, wallRelative: rel, metadata: { isUnifiedObject: true, unifiedObjectId: definitionId } }) as unknown as FloorMapShape;

/** Whether the thing opens round what it meets: a built-in bookcase (builtinAround.ts, Carl 17 dec). */
export const adapts = (shape: FloorMapShape | undefined): boolean => !!shape && !!getObjectDef(shape)?.wallBehavior.fillsWall;

/** Whether a built-in bookcase opens round it: a thing on a wall standing out from it (a desk, a TV), not one itself. */
export const opensFor = (shape: FloorMapShape): boolean =>
  isUnifiedObjectShape(shape) && !adapts(shape) && !!getObjectDef(shape)?.wallBehavior.attachesToWall && !(shape.wallRelative && flatOnWall(shape, shape.wallRelative));

/** Everything hosted by `id`, at any depth (metadata.host), as objectHost's withHostedDescendants without its import. */
function carriedBy(id: string, shapes: FloorMapShape[]): Set<string> {
  const out = new Set<string>();
  if (!id) return out;
  const hostOf = (s: FloorMapShape) => (s.metadata?.host as { id?: unknown } | undefined)?.id;
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of shapes) {
      const h = hostOf(s);
      if (typeof h === 'string' && (h === id || out.has(h)) && !out.has(s.id)) {
        out.add(s.id);
        grew = true;
      }
    }
  }
  return out;
}

/** A built-in bookcase and what it opens round, on its wall, pass into each other: neither stops, snaps or pushes the other. */
export const opensRound = (a: FloorMapShape | undefined, b: FloorMapShape): boolean => {
  if (!a || !((adapts(a) && opensFor(b)) || (adapts(b) && opensFor(a)))) return false;
  // Only against the same wall, on the same side: there it opens round the other (builtinAround.ts). A sofa along
  // another wall, or out in the room, still meets it (code review 17 dec).
  const ra = a.wallRelative;
  const rb = b.wallRelative;
  if (!ra || !rb) return false;
  if (ra.wallId === rb.wallId) return (ra.perpendicularOffset >= 0) === (rb.perpendicularOffset >= 0);
  // A corner desk's return along the bookcase's wall (deskReach.ts).
  const [bookcase, desk] = adapts(a) ? [a, b] : [b, a];
  return !!bookcase.wallRelative && !!deskReachAlong(desk, bookcase.wallRelative.wallId, bookcase.wallRelative.perpendicularOffset >= 0, useFloorMapStore.getState().shapes);
};

export function wallNeighbours(selfId: string, rel: WallRel, shapes: FloorMapShape[], placing?: FloorMapShape): WallRel[] {
  const band = (r: WallRel) => {
    const bottom = r.elevationBottom ?? 0;
    return [bottom, bottom + (r.height || Infinity)] as const;
  };
  const [lo, hi] = band(rel);
  // A unit on the other face of the wall is in another room: never in the
  // way. (It pushed a cabinet 600 mm aside and then blocked it from its corner.)
  const side = (r: WallRel) => (r.perpendicularOffset ?? 0) >= 0;
  // Something flat on the wall (an outlet, a switch, a picture) and something standing before it pass each other:
  // a desk goes over the outlet (Carl 27 nov, Louisas skrivbord flipped past a double outlet). Two of a kind still meet.
  // What is placed or moved where it is going (a thing not in the plan yet, or one coming onto this wall).
  const self = placing ?? shapes.find((s) => s.id === selfId);
  const selfFlat = flatOnWall(self, rel);
  // What the unit carries goes with it, never in its way: the oven in its tall unit is no neighbour of the unit
  // (nattvandraren 18 dec: a 50 mm drag in the wall view threw the tall unit 600 mm onto the fridge).
  const carried = carriedBy(selfId, shapes);
  const units = shapes
    .filter((s) => s.id !== selfId && !carried.has(s.id) && s.wallRelative?.wallId === rel.wallId && s.type !== 'opening' && !opensRound(self, s))
    .filter((s) => flatOnWall(s, s.wallRelative!) === selfFlat)
    .map((s) => s.wallRelative!)
    .filter((r) => side(r) === side(rel));
  return [...units, ...openingsAsRows(rel.wallId, shapes)].filter((r) => {
    const [b, t] = band(r);
    return b < hi && t > lo;
  });
}

interface WallFrame {
  wall: FloorMapShape;
  line: Line;
  ux: number;
  uy: number;
  lengthMm: number;
  insets: { start: number; end: number };
}

function wallFrame(rel: WallRel, shapes: FloorMapShape[]): WallFrame | null {
  const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
  const line = wall?.coordinates as Line | undefined;
  if (!wall || typeof line?.x1 !== 'number') return null;
  const L = Math.hypot(line.x2 - line.x1, line.y2 - line.y1);
  if (L === 0) return null;
  const walls = shapes.filter((s) => s.type === 'wall');
  const f: WallFrame = {
    wall,
    line,
    ux: (line.x2 - line.x1) / L,
    uy: (line.y2 - line.y1) / L,
    lengthMm: L / worldPerMm(),
    insets: wallEndInsetsMM(wall, walls),
  };
  const { lo, hi } = stretchAround(f, rel, walls);
  return { ...f, insets: { start: lo, end: f.lengthMm - hi } };
}

/**
 * The stretch of the wall's face the object stands on, mm along it: from the wall that meets this face before it
 * to the one after (or the corners). A wall meeting the face in a T ends a room, so nothing slides or jumps past it
 * (Carl 27 nov: Louisas skrivbord flipped through the wall into the laundry). A room boundary is no wall.
 */
function stretchAround(f: WallFrame, rel: WallRel, walls: FloorMapShape[]): { lo: number; hi: number } {
  const ppm = worldPerMm();
  const nx = -f.uy, ny = f.ux;
  const side = Math.sign(rel.perpendicularOffset + rel.depth / 2) || 1;
  const reach = wallHalfThicknessMM(f.wall) + 5;
  const frame = (x: number, y: number) => ({
    a: ((x - f.line.x1) * f.ux + (y - f.line.y1) * f.uy) / ppm,
    d: ((x - f.line.x1) * nx + (y - f.line.y1) * ny) / ppm,
  });
  let lo = f.insets.start;
  let hi = f.lengthMm - f.insets.end;
  const mid = rel.distanceFromWallStart + rel.width / 2;
  for (const o of walls) {
    if (o.id === f.wall.id || isBoundary(o) || (f.wall.planId && o.planId && o.planId !== f.wall.planId)) continue;
    const c = o.coordinates as Line | undefined;
    if (typeof c?.x1 !== 'number') continue;
    const p = frame(c.x1, c.y1), q = frame(c.x2, c.y2);
    const [foot, out] = Math.abs(p.d) <= reach ? [p, q] : Math.abs(q.d) <= reach ? [q, p] : [null, null];
    if (!foot || !out || Math.sign(out.d) !== side || Math.abs(out.d) <= reach) continue;
    if (foot.a <= 0 || foot.a >= f.lengthMm) continue;
    const half = wallHalfThicknessMM(o);
    if (foot.a < mid) lo = Math.max(lo, foot.a + half);
    else hi = Math.min(hi, foot.a - half);
  }
  return { lo, hi };
}

/** World point at `alongMm` along the wall and `perpMm` out along its left normal. */
function onWall(f: WallFrame, alongMm: number, perpMm: number): Point {
  const ppm = worldPerMm();
  return {
    x: f.line.x1 + f.ux * alongMm * ppm - f.uy * perpMm * ppm,
    y: f.line.y1 + f.uy * alongMm * ppm + f.ux * perpMm * ppm,
  };
}

/**
 * The gap an object stands in on its wall, mm along it: from the nearest unit
 * (or the corner face) before it to the nearest after it. A resize stops at
 * these, so a cabinet grows up to its neighbour, never into it.
 */
export function wallGapAround(selfId: string, rel: WallRel, shapes: FloorMapShape[]): { lo: number; hi: number } | null {
  const f = wallFrame(rel, shapes);
  if (!f) return null;
  const { left, right } = obstacles(f, wallNeighbours(selfId, rel, shapes), rel.distanceFromWallStart, rel.distanceFromWallStart + rel.width);
  return { lo: left, hi: right };
}

/**
 * The units on the same wall face and height band this object runs into, and by
 * how many mm. A width typed in the panel is not stopped by the neighbour the way
 * a drag is, so the panel says it (blind review 5 nov, panels, fynd 2: a fridge
 * widened to 700 went into the base cabinet without a word).
 */
export function wallOverlaps(selfId: string, rel: WallRel, shapes: FloorMapShape[]): { shape: FloorMapShape; mm: number }[] {
  const start = rel.distanceFromWallStart;
  const end = start + rel.width;
  const side = (r: WallRel) => (r.perpendicularOffset ?? 0) >= 0;
  const lo = rel.elevationBottom ?? 0;
  const hi = lo + (rel.height || Infinity);
  return shapes
    .filter((s) => s.id !== selfId && s.type !== 'opening' && s.wallRelative?.wallId === rel.wallId)
    .filter((s) => side(s.wallRelative!) === side(rel))
    .filter((s) => {
      const b = s.wallRelative!.elevationBottom ?? 0;
      return b < hi && b + (s.wallRelative!.height || Infinity) > lo;
    })
    .map((s) => {
      const r = s.wallRelative!;
      return { shape: s, mm: Math.round(Math.min(end, r.distanceFromWallStart + r.width) - Math.max(start, r.distanceFromWallStart)) };
    })
    .filter((o) => o.mm >= 5);
}

/** What a gap along the wall is measured to: the corner, an opening, or another unit. */
export type GapTarget = { kind: 'corner' } | { kind: 'opening' } | { kind: 'object'; shape: FloorMapShape };

/**
 * What stands at each end of the gap around an object on a wall (`lo` toward the wall's start), so
 * "Avstånd vänster 450" can say to what (beslut 27 okt: "höger 0" did not say from what).
 */
export function wallGapTargets(selfId: string, rel: WallRel, shapes: FloorMapShape[]): { lo: GapTarget; hi: GapTarget } | null {
  const f = wallFrame(rel, shapes);
  if (!f) return null;
  const start = rel.distanceFromWallStart;
  const end = start + rel.width;
  const mid = (start + end) / 2;
  let left = f.insets.start;
  let right = f.lengthMm - f.insets.end;
  let lo: GapTarget = { kind: 'corner' };
  let hi: GapTarget = { kind: 'corner' };
  const target = (n: WallRel): GapTarget => {
    const shape = shapes.find((s) => s.wallRelative === n);
    return shape ? { kind: 'object', shape } : { kind: 'opening' };
  };
  // The same choice as `obstacles`, remembering what won.
  for (const n of wallNeighbours(selfId, rel, shapes)) {
    const nStart = n.distanceFromWallStart;
    const nEnd = nStart + n.width;
    const overlap = Math.min(end, nEnd) - Math.max(start, nStart);
    if (overlap > Math.min(end - start, n.width) / 2) continue;
    if (nStart + n.width / 2 < mid) {
      if (nEnd > left) {
        left = nEnd;
        lo = target(n);
      }
    } else if (nStart < right) {
      right = nStart;
      hi = target(n);
    }
  }
  return { lo, hi };
}

/** What stands beside an interval on the wall: the nearest edge on each side, mm along the wall. */
function obstacles(f: WallFrame, neighbours: WallRel[], start: number, end: number) {
  let left = f.insets.start;
  let right = f.lengthMm - f.insets.end;
  // A neighbour belongs to the side its centre is on, so one that overlaps by a
  // few millimetres still counts as the neighbour (a negative gap) instead of
  // vanishing — typing "0" must close up to it, not jump past it. One that
  // mostly overlaps (a sink in its cabinet) stands with it, not beside it.
  const mid = (start + end) / 2;
  for (const n of neighbours) {
    const nStart = n.distanceFromWallStart;
    const nEnd = nStart + n.width;
    const overlap = Math.min(end, nEnd) - Math.max(start, nStart);
    if (overlap > Math.min(end - start, n.width) / 2) continue;
    if (nStart + n.width / 2 < mid) left = Math.max(left, nEnd);
    else right = Math.min(right, nStart);
  }
  return { left, right };
}

/**
 * Guides for a wall-hosted object: the gap from each end to the next unit or
 * the corner face, drawn along the object's front.
 */
export function alongWallGuides(selfId: string, rel: WallRel, shapes: FloorMapShape[]): SnapGuideLine[] {
  const f = wallFrame(rel, shapes);
  if (!f) return [];
  const start = rel.distanceFromWallStart;
  const end = start + rel.width;
  const { left, right } = obstacles(f, wallNeighbours(selfId, rel, shapes), start, end);
  // The front edge: away from the wall on whichever side the object stands.
  const front = rel.perpendicularOffset + rel.depth / 2 < 0 ? rel.perpendicularOffset : rel.perpendicularOffset + rel.depth;
  const guides: SnapGuideLine[] = [];
  if (start - left >= 1) {
    guides.push({ from: onWall(f, left, front), to: onWall(f, start, front), distanceLabel: fmt(start - left), kind: 'distance' });
  }
  if (right - end >= 1) {
    guides.push({ from: onWall(f, end, front), to: onWall(f, right, front), distanceLabel: fmt(right - end), kind: 'distance' });
  }
  return guides;
}

/**
 * Snap a wall-hosted object's position along its wall: its start or end
 * meets a neighbour's edge or the corner face when within `thresholdMm`, and
 * it is never left overlapping one. Returns the start (mm).
 */
export function snapAlongWall(selfId: string, rel: WallRel, shapes: FloorMapShape[], thresholdMm: number, placing?: FloorMapShape): number {
  const f = wallFrame(rel, shapes);
  if (!f) return rel.distanceFromWallStart;
  const start = rel.distanceFromWallStart;
  const w = rel.width;
  const edges = [f.insets.start, f.lengthMm - f.insets.end];
  const neighbours = wallNeighbours(selfId, rel, shapes, placing);
  for (const n of neighbours) {
    edges.push(n.distanceFromWallStart, n.distanceFromWallStart + n.width);
  }
  let best = start;
  let bestD = thresholdMm;
  for (const e of edges) {
    for (const candidate of [e, e - w]) {
      const d = Math.abs(candidate - start);
      if (d < bestD) {
        bestD = d;
        best = candidate;
      }
    }
  }
  best = Math.max(f.insets.start, Math.min(f.lengthMm - f.insets.end - w, best));
  // Never over a neighbour at the same height (a door, the next unit): the
  // object stops at the frame, and jumps past it once the pointer is beyond
  // the middle — like a slider with a dead zone.
  // A unit that can house this one (the tall unit for an oven) is not in the way: it may go in.
  const housing = housingUnits(selfId, rel, shapes);
  const housingRels = new Set(shapes.filter((s) => housing.has(s.id)).map((s) => s.wallRelative));
  for (const n of neighbours) {
    if (housingRels.has(n)) continue;
    const nEnd = n.distanceFromWallStart + n.width;
    if (best + w <= n.distanceFromWallStart + 1 || best >= nEnd - 1) continue;
    const before = n.distanceFromWallStart - w;
    const after = nEnd;
    const fitsBefore = before >= f.insets.start - 1;
    const fitsAfter = after + w <= f.lengthMm - f.insets.end + 1;
    const mid = (n.distanceFromWallStart + nEnd) / 2;
    const wantAfter = best + w / 2 > mid;
    best = wantAfter ? (fitsAfter ? after : before) : fitsBefore ? before : after;
  }
  // Never past the stretch's ends, even where no side has room: the object stays in its room.
  return Math.max(f.insets.start, Math.min(f.lengthMm - f.insets.end - w, best));
}

/**
 * Snap one moving edge of a wall-hosted object (a resize handle) to the edges
 * beside it. `edgeMm` is where the pointer puts the edge along the wall.
 */
export function snapWallEdge(
  selfId: string,
  rel: WallRel,
  shapes: FloorMapShape[],
  edgeMm: number,
  thresholdMm: number
): { edge: number; snapped: boolean } {
  const f = wallFrame(rel, shapes);
  if (!f) return { edge: edgeMm, snapped: false };
  const lo = f.insets.start;
  const hi = f.lengthMm - f.insets.end;
  const edges = [lo, hi];
  for (const n of wallNeighbours(selfId, rel, shapes)) {
    edges.push(n.distanceFromWallStart, n.distanceFromWallStart + n.width);
  }
  let best = edgeMm;
  let bestD = thresholdMm;
  for (const e of edges) {
    const d = Math.abs(e - edgeMm);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return { edge: Math.max(lo, Math.min(hi, best)), snapped: best !== edgeMm };
}

/** Axis-aligned box of an object at a given centre (its rotation included). */
export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** A wall's faces only count across its thickness — its ends are not edges to line up with. */
  facesOn?: 'x' | 'y';
  /** Underside and top in mm; a wall stands from floor to ceiling. */
  bottom?: number;
  top?: number;
  /** The object it is the box of; none for a wall. */
  ownerId?: string;
}

/**
 * The face a free object snapped to (plan world units across, mm up): on `axis` at `at`, running `from`..`to` across,
 * `bottom`..`top` high. 3D lights it while the hand is still down, so you see what it will lie against.
 */
export interface SnapFace {
  axis: 'x' | 'y';
  at: number;
  from: number;
  to: number;
  bottom: number;
  top: number;
}

/**
 * Would `a` shifted by (dx, dy) stand inside `b`? A snap never puts a thing in another (Carl 1 dec: a board beside a
 * cupboard went into its side; "dom ska bara ligga mot varandra"). Over or under it is no clash: a shelf over a base unit.
 */
function insideAfter(a: Box, b: Box, dx: number, dy: number): boolean {
  const TOUCH = 0.01;
  const across =
    Math.min(a.maxX + dx, b.maxX) - Math.max(a.minX + dx, b.minX) > TOUCH && Math.min(a.maxY + dy, b.maxY) - Math.max(a.minY + dy, b.minY) > TOUCH;
  if (!across) return false;
  if (a.bottom == null || a.top == null || b.bottom == null || b.top == null) return true;
  return Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom) > 1;
}

function boxAt(shape: FloorMapShape, center: Point): Box | null {
  const fp = objectFootprintWorld(shape);
  if (!fp) return null;
  const rad = (objectPlacement(shape).rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const hw = (fp.w * cos + fp.d * sin) / 2;
  const hh = (fp.w * sin + fp.d * cos) / 2;
  const size = objectSize(shape);
  const up = size?.height != null ? { bottom: size.bottom, top: size.bottom + size.height } : {};
  return { minX: center.x - hw, minY: center.y - hh, maxX: center.x + hw, maxY: center.y + hh, ...up };
}

/** Wall faces as axis-aligned boxes (only near-axis walls; a slanted wall has no clean face to snap to). */
function wallBoxes(shapes: FloorMapShape[]): Box[] {
  const ppm = worldPerMm();
  const out: Box[] = [];
  for (const s of shapes) {
    if (s.type !== 'wall') continue;
    const c = s.coordinates as Line;
    if (typeof c?.x1 !== 'number') continue;
    const half = wallHalfThicknessMM(s) * ppm;
    const axis = Math.abs(c.y1 - c.y2) < 0.5 ? 'x' : Math.abs(c.x1 - c.x2) < 0.5 ? 'y' : null;
    if (!axis) continue;
    const [from, to] = axis === 'x' ? [c.x1, c.x2] : [c.y1, c.y2];
    // An opening without a door has no face to lie against (wallPassages); the wall over it is no face either.
    for (const p of wallPieces(s, axis, Math.min(from, to), Math.max(from, to), shapes)) {
      if (p.bottom > 0) continue;
      out.push(
        axis === 'x'
          ? { minX: p.from, maxX: p.to, minY: c.y1 - half, maxY: c.y1 + half, facesOn: 'y' }
          : { minX: c.x1 - half, maxX: c.x1 + half, minY: p.from, maxY: p.to, facesOn: 'x' }
      );
    }
  }
  return out;
}

/** Everything a free object can line up with: the other objects' boxes and the wall faces. */
function nearbyBoxes(shape: FloorMapShape, shapes: FloorMapShape[], planId: string | null): Box[] {
  const onPlan = shapes.filter((s) => !planId || !s.planId || s.planId === planId);
  return [
    ...onPlan
      .filter((s) => s.id !== shape.id && isUnifiedObjectShape(s))
      .map((s): Box | null => {
        const b = boxAt(s, objectPlacement(s).center);
        return b ? { ...b, ownerId: s.id } : null;
      })
      .filter((b): b is Box => !!b),
    ...wallBoxes(onPlan),
  ];
}

/**
 * One edge of a free object (a resize handle) snapping along `axis`: to the
 * other objects' edges, and to the wall face on its own side. `fixed` is the
 * object's other edge on that axis — a wall's far face would put the object
 * inside the wall, so only the face between the fixed edge and the pointer
 * counts.
 */
export function snapFreeEdge(
  shape: FloorMapShape,
  axis: 'x' | 'y',
  fixed: number,
  edge: number,
  shapes: FloorMapShape[],
  planId: string | null,
  thresholdWorld: number
): { edge: number; snapped: boolean } {
  const box = boxAt(shape, objectPlacement(shape).center);
  if (!box) return { edge, snapped: false };
  const [min, max, oMin, oMax] = axis === 'x' ? (['minX', 'maxX', 'minY', 'maxY'] as const) : (['minY', 'maxY', 'minX', 'maxX'] as const);
  const near = thresholdWorld * 4;
  const dir = Math.sign(edge - fixed) || 1;
  let best = edge;
  let bestD = thresholdWorld;
  for (const o of nearbyBoxes(shape, shapes, planId)) {
    if (o.facesOn && o.facesOn !== axis) continue;
    if (o[oMax] < box[oMin] - near || o[oMin] > box[oMax] + near) continue;
    for (const theirs of [o[min], o[max]]) {
      // The near face only: never across the wall.
      if (o.facesOn && (theirs - fixed) * dir > (o[dir > 0 ? min : max] - fixed) * dir + 0.01) continue;
      const d = Math.abs(theirs - edge);
      if (d < bestD) {
        bestD = d;
        best = theirs;
      }
    }
  }
  return { edge: best, snapped: best !== edge };
}

/**
 * Free (not wall-hosted) object: snap its box edges to other objects' edges
 * and to wall faces, then read the distance to the nearest thing on each
 * side. Returns the adjusted centre and the guides to draw.
 */
export function snapFreeObject(
  shape: FloorMapShape,
  center: Point,
  shapes: FloorMapShape[],
  planId: string | null,
  thresholdWorld: number,
  /** The way the hand is going (3D): it snaps to what it moves toward, not to what lies behind it. */
  dir?: Point
): { center: Point; guides: SnapGuideLine[]; faces: SnapFace[] } {
  const box = boxAt(shape, center);
  if (!box) return { center, guides: [], faces: [] };
  const others = nearbyBoxes(shape, shapes, planId);
  const faces: SnapFace[] = [];
  const dirLen = dir ? Math.hypot(dir.x, dir.y) : 0;

  // Per axis, the smallest shift that puts one of our edges on one of theirs,
  // among boxes that overlap us on the other axis (beside us, not far away).
  const near = thresholdWorld * 4;
  const shiftFor = (axis: 'x' | 'y') => {
    const [min, max, oMin, oMax] = axis === 'x' ? ['minX', 'maxX', 'minY', 'maxY'] as const : ['minY', 'maxY', 'minX', 'maxX'] as const;
    let best = 0;
    let bestD = thresholdWorld;
    let bestFace: SnapFace | null = null;
    const along = dir && dirLen > 0 ? (axis === 'x' ? dir.x : dir.y) / dirLen : 0;
    for (const o of others) {
      if (o.facesOn && o.facesOn !== axis) continue;
      if (o[oMax] < box[oMin] - near || o[oMin] > box[oMax] + near) continue;
      for (const mine of [box[min], box[max]]) {
        for (const theirs of [o[min], o[max]]) {
          const faceToFace = (mine === box[min]) !== (theirs === o[min]);
          // Against a wall only face to face: the same-side pair would put
          // the object inside the wall. Objects also line up front to front.
          if (o.facesOn && !faceToFace) continue;
          if (faceToFace) {
            // Only what it can lie against: something in the same height (a shelf above passes over).
            if (box.bottom != null && box.top != null && o.bottom != null && o.top != null && Math.min(box.top, o.top) - Math.max(box.bottom, o.bottom) <= 1) continue;
            // Toward the hand: a face behind the way it is going does not pull it back (3D).
            const ahead = mine === box[max] ? 1 : -1;
            if (along * ahead < -0.3) continue;
          }
          const d = theirs - mine;
          if (insideAfter(box, o, axis === 'x' ? d : 0, axis === 'y' ? d : 0)) continue;
          if (Math.abs(d) < bestD) {
            bestD = Math.abs(d);
            best = d;
            bestFace = {
              axis,
              at: theirs,
              from: Math.max(o[oMin], box[oMin]),
              to: Math.min(o[oMax], box[oMax]),
              bottom: o.bottom ?? 0,
              top: o.top ?? box.top ?? 0,
            };
          }
        }
      }
    }
    if (bestFace) faces.push(bestFace);
    return best;
  };
  const dx = shiftFor('x');
  const dy = shiftFor('y');
  const snapped = { x: center.x + dx, y: center.y + dy };
  const b = { minX: box.minX + dx, maxX: box.maxX + dx, minY: box.minY + dy, maxY: box.maxY + dy };

  // Distance guides: from the middle of each side to the nearest box straight ahead.
  const ppm = worldPerMm();
  const reach = 3000 * ppm;
  const midX = (b.minX + b.maxX) / 2;
  const midY = (b.minY + b.maxY) / 2;
  const guides: SnapGuideLine[] = [];
  const ahead = (dir: 'left' | 'right' | 'up' | 'down') => {
    let dist = Infinity;
    for (const o of others) {
      const facing =
        dir === 'left' || dir === 'right' ? o.minY < midY && o.maxY > midY : o.minX < midX && o.maxX > midX;
      if (!facing) continue;
      const d =
        dir === 'left' ? b.minX - o.maxX : dir === 'right' ? o.minX - b.maxX : dir === 'up' ? b.minY - o.maxY : o.minY - b.maxY;
      if (d >= -0.01 && d < dist) dist = Math.max(0, d);
    }
    if (!(dist >= 1 * ppm && dist <= reach)) return;
    const from =
      dir === 'left' ? { x: b.minX, y: midY } : dir === 'right' ? { x: b.maxX, y: midY } : dir === 'up' ? { x: midX, y: b.minY } : { x: midX, y: b.maxY };
    const to =
      dir === 'left' ? { x: b.minX - dist, y: midY } : dir === 'right' ? { x: b.maxX + dist, y: midY } : dir === 'up' ? { x: midX, y: b.minY - dist } : { x: midX, y: b.maxY + dist };
    guides.push({ from, to, distanceLabel: fmt(dist / ppm), kind: 'distance', dir });
  };
  (['left', 'right', 'up', 'down'] as const).forEach(ahead);
  // Four lines at once is noise: per axis keep the nearer side, both only when
  // the object is close to both (centring in a niche).
  const BOTH_MM = 500;
  const keep = (a: SnapGuideLine | undefined, b: SnapGuideLine | undefined) => {
    if (!a || !b) return [a, b];
    const la = gapOf(a);
    const lb = gapOf(b);
    if (la <= BOTH_MM * ppm && lb <= BOTH_MM * ppm) return [a, b];
    return la <= lb ? [a] : [b];
  };
  const gapOf = (g: SnapGuideLine) => Math.hypot(g.to.x - g.from.x, g.to.y - g.from.y);
  const byDir = (['left', 'right', 'up', 'down'] as const).map((d) => guides.find((g) => g.dir === d));
  return {
    center: snapped,
    guides: [...keep(byDir[0], byDir[1]), ...keep(byDir[2], byDir[3])].filter((g): g is SnapGuideLine => !!g),
    faces,
  };
}

export type WorldDir = 'left' | 'right' | 'up' | 'down';

/**
 * A free object's clear distance to the nearest object or wall face straight
 * out from each side (world units; null = nothing that way). Unlike the drag
 * guides, anything overlapping the side counts — not just what is opposite
 * its middle — since these are the numbers you type to place it exactly.
 */
export function freeGapsWorld(shape: FloorMapShape, shapes: FloorMapShape[], planId: string | null): Record<WorldDir, number | null> | null {
  const hits = freeGapHitsWorld(shape, shapes, planId);
  if (!hits) return null;
  const d = (dir: WorldDir) => hits[dir]?.dist ?? null;
  return { left: d('left'), right: d('right'), up: d('up'), down: d('down') };
}

/** The nearest face straight out each way and whose it is: an object id, or null for a wall (3D-ronden 8 dec, b-37). */
export function freeGapHitsWorld(
  shape: FloorMapShape,
  shapes: FloorMapShape[],
  planId: string | null
): Record<WorldDir, { dist: number; ownerId: string | null } | null> | null {
  const b = boxAt(shape, objectPlacement(shape).center);
  if (!b) return null;
  const others = nearbyBoxes(shape, shapes, planId);
  const EPS = 0.01;
  const hit = (dir: WorldDir): { dist: number; ownerId: string | null } | null => {
    let best: { dist: number; ownerId: string | null } | null = null;
    for (const o of others) {
      const facing = dir === 'left' || dir === 'right' ? o.minY < b.maxY - EPS && o.maxY > b.minY + EPS : o.minX < b.maxX - EPS && o.maxX > b.minX + EPS;
      if (!facing) continue;
      const d = dir === 'left' ? b.minX - o.maxX : dir === 'right' ? o.minX - b.maxX : dir === 'up' ? b.minY - o.maxY : o.minY - b.maxY;
      if (d >= -EPS && (!best || d < best.dist)) best = { dist: Math.max(0, d), ownerId: o.ownerId ?? null };
    }
    return best;
  };
  return { left: hit('left'), right: hit('right'), up: hit('up'), down: hit('down') };
}
