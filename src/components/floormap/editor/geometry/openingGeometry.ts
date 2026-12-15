/**
 * Geometry for wall-hosted openings (doors/windows/sliding/passage).
 *
 * An opening stores no world geometry of its own: parentWallId +
 * positionOnWall (0–1, center) + metadata.widthMM. Everything renderable is
 * derived from the host wall here, so openings follow the wall automatically
 * when it moves.
 */

import { FloorMapShape, LineCoordinates } from '../../types';
import { mmToWorld, worldToMm } from '../core/units';
import { heightAlong, topEdge, wallTopOf } from './wallTop';

export interface Point {
  x: number;
  y: number;
}

export const OPENING_DEFAULT_WIDTH_MM: Record<string, number> = {
  door: 890, // Swedish M9
  window: 1200,
  balcony_door: 900,
  sliding: 1590,
  passage: 900,
  niche: 600,
};

/** An opening's width (mm): its own, else its sort's standard. One rule for plan, wall view, 3D and Mängder. */
export function openingWidthMM(
  opening: { metadata?: FloorMapShape['metadata']; openingKind?: FloorMapShape['openingKind'] },
  kind: string = opening.openingKind ?? 'door'
): number {
  return (opening.metadata?.widthMM as number) || OPENING_DEFAULT_WIDTH_MM[kind] || 900;
}

/** Standard heights (mm): a window 1 200 tall on a 900 sill, doors 2 100 from the floor. */
export const OPENING_DEFAULT_HEIGHT_MM: Record<string, number> = {
  door: 2100,
  window: 1200,
  balcony_door: 2100,
  sliding: 2100,
  passage: 2100,
  niche: 300,
};
export const WINDOW_DEFAULT_SILL_MM = 900;
export const NICHE_DEFAULT_SILL_MM = 1100;
export const NICHE_DEFAULT_DEPTH_MM = 100;

/** Kinds that sit above the floor on a sill: a window, a niche. */
export const hasSill = (kind: FloorMapShape['openingKind']): boolean => kind === 'window' || kind === 'niche';

/**
 * A niche (BACKLOG wall-niche-and-glass) is an opening that does not go
 * through: a recess `depthMM` deep into the wall from one face. `side` 1 is
 * the wall's normal side (the plan's n, 3D's local +z), -1 the other.
 */
export function nicheOf(opening: Pick<FloorMapShape, 'openingKind' | 'metadata'>, wallThicknessMM?: number): { depthMM: number; side: 1 | -1 } | null {
  if (opening.openingKind !== 'niche') return null;
  const meta = (opening.metadata ?? {}) as { depthMM?: number; nicheSide?: 'front' | 'back' };
  const want = typeof meta.depthMM === 'number' && meta.depthMM > 0 ? meta.depthMM : NICHE_DEFAULT_DEPTH_MM;
  // Never through the wall: at least 20 mm stays behind the recess.
  const depthMM = wallThicknessMM ? Math.min(want, Math.max(10, wallThicknessMM - 20)) : want;
  return { depthMM, side: meta.nicheSide === 'back' ? -1 : 1 };
}

/**
 * An opening's height and sill (bottom above the floor), in mm — the one
 * answer the plan's panel, the wall view and 3D all read. Only windows and
 * niches have a sill; everything else stands on the floor.
 */
export function openingHeights(opening: Pick<FloorMapShape, 'openingKind' | 'metadata'>): { heightMM: number; sillMM: number } {
  const kind = opening.openingKind ?? 'door';
  const meta = (opening.metadata ?? {}) as { heightMM?: number; sillHeightMM?: number };
  const heightMM = typeof meta.heightMM === 'number' && meta.heightMM > 0 ? meta.heightMM : OPENING_DEFAULT_HEIGHT_MM[kind] ?? 2100;
  const defaultSill = kind === 'niche' ? NICHE_DEFAULT_SILL_MM : WINDOW_DEFAULT_SILL_MM;
  const sillMM = hasSill(kind) ? (typeof meta.sillHeightMM === 'number' ? meta.sillHeightMM : defaultSill) : 0;
  return { heightMM, sillMM };
}

/**
 * The highest an opening can reach on its wall: the wall's top over the opening's span, its lowest point there
 * (a sloping or rounded top lowers it). mm from the floor.
 */
export function openingCeilingMM(opening: Pick<FloorMapShape, 'positionOnWall' | 'metadata'>, wall: FloorMapShape): number {
  const top = wallTopOf(wall);
  const placement = openingPlacement(opening, wall);
  if (!placement) return Math.max(top.start, top.end);
  const { frame } = placement;
  const along = (p: Point) => worldToMm((p.x - frame.a.x) * frame.u.x + (p.y - frame.a.y) * frame.u.y);
  const lengthMM = worldToMm(frame.length);
  const edge = topEdge(top, lengthMM);
  const from = along(placement.edgeStart);
  const to = along(placement.edgeEnd);
  let low = Math.min(heightAlong(edge, from), heightAlong(edge, to));
  for (const [x, y] of edge) if (x > Math.min(from, to) && x < Math.max(from, to)) low = Math.min(low, y);
  return Math.round(low);
}

/** "Till taket" is a relation, not a number (dom 3 dec): the opening follows its wall's top. */
export function goesToCeiling(opening: Pick<FloorMapShape, 'metadata'>): boolean {
  return opening.metadata?.toCeiling === true;
}

/** The kinds an opening can be, with their names (plan toolbar, Öppningsdetaljer). */
export const OPENING_KINDS: { kind: NonNullable<FloorMapShape['openingKind']>; labelKey: string; fallback: string }[] = [
  { kind: 'door', labelKey: 'floormap.opening.door', fallback: 'Dörr' },
  { kind: 'window', labelKey: 'floormap.opening.window', fallback: 'Fönster' },
  { kind: 'balcony_door', labelKey: 'floormap.opening.balconyDoor', fallback: 'Balkongdörr' },
  { kind: 'sliding', labelKey: 'floormap.opening.sliding', fallback: 'Skjutdörr' },
  { kind: 'passage', labelKey: 'floormap.opening.passage', fallback: 'Öppning' },
  { kind: 'niche', labelKey: 'floormap.opening.niche', fallback: 'Nisch' },
];

export interface WallFrame {
  a: Point;
  b: Point;
  length: number;
  /** Unit vector along the wall. */
  u: Point;
  /** Unit normal. */
  n: Point;
  halfThickness: number;
}

export function wallFrame(wall: FloorMapShape): WallFrame | null {
  if (!wall.coordinates || !('x1' in (wall.coordinates as object))) return null;
  const c = wall.coordinates as LineCoordinates;
  const length = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (length === 0) return null;
  const u = { x: (c.x2 - c.x1) / length, y: (c.y2 - c.y1) / length };
  return {
    a: { x: c.x1, y: c.y1 },
    b: { x: c.x2, y: c.y2 },
    length,
    u,
    n: { x: -u.y, y: u.x },
    halfThickness: mmToWorld(wall.thicknessMM ?? 100) / 2,
  };
}

/** Project a world point onto a wall; returns t (0–1) and distance to the centerline. */
export function projectOntoWall(point: Point, frame: WallFrame): { t: number; distance: number } {
  const relX = point.x - frame.a.x;
  const relY = point.y - frame.a.y;
  const along = relX * frame.u.x + relY * frame.u.y;
  const t = along / frame.length;
  const clamped = Math.max(0, Math.min(1, t));
  const closest = {
    x: frame.a.x + frame.u.x * clamped * frame.length,
    y: frame.a.y + frame.u.y * clamped * frame.length,
  };
  return { t: clamped, distance: Math.hypot(point.x - closest.x, point.y - closest.y) };
}

/**
 * The widest an opening can be in its wall: the wall's length. A typed 1 000 in a 900 piece of
 * wall becomes 900, and the field says so ("högst 900 här") instead of quietly changing it (våg 4).
 */
export function openingMaxWidthMM(opening: FloorMapShape, shapes: FloorMapShape[]): number | null {
  const wall = shapes.find((s) => s.id === opening.parentWallId);
  const frame = wall ? wallFrame(wall) : null;
  return frame ? Math.round(worldToMm(frame.length)) : null;
}

/** Clamp positionOnWall so the whole opening stays on the wall. */
export function clampPosition(t: number, widthWorld: number, frame: WallFrame): number {
  const halfT = widthWorld / 2 / frame.length;
  if (frame.length <= widthWorld) return 0.5;
  return Math.max(halfT, Math.min(1 - halfT, t));
}

export interface OpeningPlacement {
  center: Point;
  /** Quad covering the wall body at the opening (for the graphic cut). */
  rect: Point[];
  /** Opening edge points on the centerline (start side, end side). */
  edgeStart: Point;
  edgeEnd: Point;
  widthWorld: number;
  frame: WallFrame;
}

export function openingPlacement(
  opening: Pick<FloorMapShape, 'positionOnWall' | 'metadata'>,
  wall: FloorMapShape
): OpeningPlacement | null {
  const frame = wallFrame(wall);
  if (!frame) return null;
  // Never wider than its wall: every view (plan, wall view, 3D) shows the same width.
  const widthWorld = Math.min(mmToWorld(openingWidthMM(opening)), frame.length);
  const t = clampPosition(opening.positionOnWall ?? 0.5, widthWorld, frame);
  const center = {
    x: frame.a.x + frame.u.x * t * frame.length,
    y: frame.a.y + frame.u.y * t * frame.length,
  };
  const hw = widthWorld / 2;
  const ht = frame.halfThickness + 0.25; // slight overdraw so the cut fully covers the wall fill
  const { u, n } = frame;
  const rect = [
    { x: center.x - u.x * hw + n.x * ht, y: center.y - u.y * hw + n.y * ht },
    { x: center.x + u.x * hw + n.x * ht, y: center.y + u.y * hw + n.y * ht },
    { x: center.x + u.x * hw - n.x * ht, y: center.y + u.y * hw - n.y * ht },
    { x: center.x - u.x * hw - n.x * ht, y: center.y - u.y * hw - n.y * ht },
  ];
  return {
    center,
    rect,
    edgeStart: { x: center.x - u.x * hw, y: center.y - u.y * hw },
    edgeEnd: { x: center.x + u.x * hw, y: center.y + u.y * hw },
    widthWorld,
    frame,
  };
}

/**
 * A door's leaf as the plan draws it: the hinge (the opening's start for
 * 'left', its end for 'right'), the open leaf's tip, and the rotation of the
 * 90° swing arc. The leaf opens to the wall's left (+n) for 'left' and to its
 * right for 'right' — unless `swingSide` (a door read off a drawing) says
 * which side, apart from the hinge.
 */
export function doorLeaf(
  placement: Pick<OpeningPlacement, 'edgeStart' | 'edgeEnd' | 'widthWorld' | 'frame'>,
  openingDirection: 'left' | 'right' | undefined,
  swingSide?: 'left' | 'right',
): { hinge: Point; leafEnd: Point; arcRotationDeg: number } {
  const { edgeStart, edgeEnd, widthWorld, frame } = placement;
  const flip = openingDirection === 'right' ? -1 : 1;
  const hinge = flip === 1 ? edgeStart : edgeEnd;
  const leafDir = flip === 1 ? frame.u : { x: -frame.u.x, y: -frame.u.y };
  const side = swingSide === 'left' ? 1 : swingSide === 'right' ? -1 : flip;
  const open = { x: frame.n.x * side, y: frame.n.y * side };
  const leafEnd = { x: hinge.x + open.x * widthWorld, y: hinge.y + open.y * widthWorld };
  // The arc runs clockwise from its rotation: from the closed leaf when a
  // quarter turn clockwise reaches the open side, else from the open leaf.
  const clockwiseReachesOpen = -leafDir.y * open.x + leafDir.x * open.y > 0;
  const arcRotationDeg = (Math.atan2(leafDir.y, leafDir.x) * 180) / Math.PI - (clockwiseReachesOpen ? 0 : 90);
  return { hinge, leafEnd, arcRotationDeg };
}

/** Nearest wall on the plan within a world-distance threshold. */
export function findNearestWall(
  point: Point,
  shapes: FloorMapShape[],
  planId: string | null,
  maxDistance: number
): { wall: FloorMapShape; t: number } | null {
  let best: { wall: FloorMapShape; t: number; distance: number } | null = null;
  for (const shape of shapes) {
    if (shape.type !== 'wall') continue;
    if (planId && shape.planId && shape.planId !== planId) continue;
    const frame = wallFrame(shape);
    if (!frame) continue;
    const { t, distance } = projectOntoWall(point, frame);
    if (distance < maxDistance && (!best || distance < best.distance)) {
      best = { wall: shape, t, distance };
    }
  }
  return best ? { wall: best.wall, t: best.t } : null;
}

/** Gap between a copied opening and the one it was copied from. */
const OPENING_COPY_GAP_MM = 100;

/**
 * Where a copy of a lone opening goes (Cmd+D, Cmd+C/V; user test F29/F123):
 * on the same wall, next to the original — after it first, else before it —
 * clear of every other opening on that wall. Null when the wall has no room.
 */
export function openingCopySlot(opening: FloorMapShape, shapes: FloorMapShape[]): number | null {
  const wall = shapes.find((s) => s.id === opening.parentWallId);
  const frame = wall && wallFrame(wall);
  if (!frame) return null;
  const widthOf = (o: FloorMapShape) => mmToWorld(openingWidthMM(o));
  const w = widthOf(opening);
  const at = (opening.positionOnWall ?? 0.5) * frame.length;
  const step = w + mmToWorld(OPENING_COPY_GAP_MM);
  const taken = shapes
    .filter((s) => s.type === 'opening' && s.parentWallId === opening.parentWallId)
    .map((s) => ({ c: (s.positionOnWall ?? 0.5) * frame.length, hw: widthOf(s) / 2 }));
  const free = (c: number) =>
    c - w / 2 >= 0 &&
    c + w / 2 <= frame.length &&
    taken.every((o) => Math.abs(o.c - c) >= o.hw + w / 2 + mmToWorld(OPENING_COPY_GAP_MM) - 1e-6);
  // Nearest free spot first: right next to it, then one further out, either side.
  for (let k = 1; k * step <= frame.length; k++) {
    for (const c of [at + k * step, at - k * step]) if (free(c)) return c / frame.length;
  }
  return null;
}


/** A window's glass (`metadata.glass`): clear by default. */
export type WindowGlass = 'clear' | 'wired' | 'frosted';
export const WINDOW_GLASSES: WindowGlass[] = ['clear', 'wired', 'frosted'];
export const windowGlassOf = (meta: Record<string, unknown> | undefined): WindowGlass =>
  meta?.glass === 'wired' || meta?.glass === 'frosted' ? meta.glass : 'clear';

/**
 * What is over a door (`metadata.aboveDoor`, Carl 15 dec: "en ovanpåliggande mindre glasfönsterruta i stället för vägg
 * ovanför dörrkarmen"): the wall, or an överljus, a pane of glass from the door's frame up to the ceiling. The door's
 * own size is untouched; the glass reaches the wall's top as a relation, so a higher ceiling takes it along.
 */
export type AboveDoor = 'wall' | 'glass';
export const ABOVE_DOOR: AboveDoor[] = ['wall', 'glass'];

/**
 * Openings that can have glass over them: a door, a sliding door and a doorless opening (the post into Gotlandsgatan's
 * kitchen, Carl 15 dec) that do not already reach the ceiling.
 */
export function hasAboveDoorChoice(opening: Pick<FloorMapShape, 'openingKind' | 'metadata'>): boolean {
  const kind = opening.openingKind ?? 'door';
  return (kind === 'door' || kind === 'sliding' || kind === 'passage') && !goesToCeiling(opening);
}

export function aboveDoorOf(opening: Pick<FloorMapShape, 'openingKind' | 'metadata'>): AboveDoor {
  return hasAboveDoorChoice(opening) && opening.metadata?.aboveDoor === 'glass' ? 'glass' : 'wall';
}

/** Below this there is no room for a pane over the door: the frame alone fills it. */
export const MIN_TRANSOM_MM = 100;

/**
 * The överljus over a door, mm from the floor: from the top of the door to `ceilingMM` (the wall's top over it).
 * Null when the door has wall over it, or the ceiling leaves no room for glass.
 */
export function transomOf(opening: Pick<FloorMapShape, 'openingKind' | 'metadata'>, ceilingMM: number): { bottom: number; top: number } | null {
  if (aboveDoorOf(opening) !== 'glass') return null;
  const { heightMM, sillMM } = openingHeights(opening);
  const bottom = sillMM + heightMM;
  return ceilingMM - bottom >= MIN_TRANSOM_MM ? { bottom, top: ceilingMM } : null;
}
