/**
 * The length an architect writes on a wall: the room's inside on the room's side, the outside on
 * the outside, never the centre line (Carl 21 okt: "Det du skrev in är det som står på ritningen,
 * och det snickaren mäter på plats"). A wall is stored as a centre line with a thickness; a face
 * is that line moved out half the thickness, and it ends where it meets the face of the wall
 * standing at its corner. Inside a corner that is half the other wall short of the centre line,
 * outside a corner half the other wall past it. A free end, or a straight continuation, ends
 * where the centre line ends.
 *
 * "front" is the side the normal (-uy, ux) of a → b points to, as in wallSides.
 */
import type { FloorMapShape, LineCoordinates } from '../../types';
import { isBoundary } from '../../utils/wallKind';
import { mmToWorld, worldToMm } from '../core/units';
import { WALL_WELD_MM } from './wallGraph';
import { roomsBesideWall, type WallSideKey } from './wallSides';
import type { RunFaces } from './dimensionLabels';

type Point = { x: number; y: number };
type Seg = { id: string; a: Point; b: Point; half: number };

/** What the plan's lengths measure: the faces (default) or the centre lines (c/c). */
export type DimensionReference = 'inside' | 'centre';

/** Straight on: no corner, the face ends with the centre line. */
const STRAIGHT = 0.05;

const segsOf = (walls: FloorMapShape[]): Seg[] =>
  walls
    .filter((w) => w.type === 'wall' && !isBoundary(w) && typeof (w.coordinates as LineCoordinates)?.x1 === 'number')
    .map((w) => {
      const c = w.coordinates as LineCoordinates;
      return { id: w.id, a: { x: c.x1, y: c.y1 }, b: { x: c.x2, y: c.y2 }, half: mmToWorld(w.thicknessMM ?? 100) / 2 };
    })
    .filter((s) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) > 0);

/** Directions (away from p) and half thicknesses of the walls standing at p, the run's own pieces left out. */
function wallsAt(p: Point, own: Set<string>, segs: Seg[], weld: number): { d: Point; half: number }[] {
  const out: { d: Point; half: number }[] = [];
  for (const s of segs) {
    if (own.has(s.id)) continue;
    const L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    const u = { x: (s.b.x - s.a.x) / L, y: (s.b.y - s.a.y) / L };
    if (Math.hypot(s.a.x - p.x, s.a.y - p.y) <= weld) out.push({ d: u, half: s.half });
    else if (Math.hypot(s.b.x - p.x, s.b.y - p.y) <= weld) out.push({ d: { x: -u.x, y: -u.y }, half: s.half });
    else {
      // p against the middle of s (the head of a T): s stands there both ways.
      const t = (p.x - s.a.x) * u.x + (p.y - s.a.y) * u.y;
      const off = Math.abs((p.x - s.a.x) * u.y - (p.y - s.a.y) * u.x);
      if (t > weld && t < L - weld && off <= weld) {
        out.push({ d: u, half: s.half }, { d: { x: -u.x, y: -u.y }, half: s.half });
      }
    }
  }
  return out;
}

/**
 * How far the face on side `n` starts from the centre line's end p, along `inward` (into the run):
 * positive inside a corner, negative outside it, 0 at a free end or a straight continuation.
 */
function faceInset(p: Point, inward: Point, n: Point, half: number, others: { d: Point; half: number }[]): number {
  // The first wall met turning from the run towards this face bounds the face.
  let first: { alpha: number; half: number } | null = null;
  for (const o of others) {
    let alpha = Math.atan2(o.d.x * n.x + o.d.y * n.y, o.d.x * inward.x + o.d.y * inward.y);
    if (alpha < 0) alpha += 2 * Math.PI;
    if (alpha < STRAIGHT || alpha > 2 * Math.PI - STRAIGHT) continue; // lies along the run
    if (!first || alpha < first.alpha) first = { alpha, half: o.half };
  }
  if (!first || Math.abs(first.alpha - Math.PI) < STRAIGHT) return 0;
  const { alpha } = first;
  const t = (first.half + half * Math.cos(alpha)) / Math.sin(alpha);
  // A very sharp corner is cut short, as the drawn outline is, never a needle.
  const limit = 3 * Math.max(half, first.half);
  return Math.max(-limit, Math.min(limit, t));
}

/**
 * The length of each face of the straight stretch a → b (made of the walls `ids`), world units.
 * `walls` is every wall on the plan; walls more than a weld apart do not meet.
 */
export function faceLengths(
  run: { ids: string[]; a: Point; b: Point },
  walls: FloorMapShape[],
): Record<WallSideKey, number> {
  const L = Math.hypot(run.b.x - run.a.x, run.b.y - run.a.y);
  const ends = faceEnds(run, walls);
  const side = (k: WallSideKey) => Math.max(0, L - ends[k].a - ends[k].b);
  return { front: side('front'), back: side('back') };
}

/**
 * Where each face of a → b starts and stops, as distances in from the centre line's ends
 * (world units; negative = past the end, outside a corner).
 */
export function faceEnds(
  run: { ids: string[]; a: Point; b: Point },
  walls: FloorMapShape[],
): Record<WallSideKey, { a: number; b: number }> {
  const L = Math.hypot(run.b.x - run.a.x, run.b.y - run.a.y);
  if (L === 0) return { front: { a: 0, b: 0 }, back: { a: 0, b: 0 } };
  const u = { x: (run.b.x - run.a.x) / L, y: (run.b.y - run.a.y) / L };
  const segs = segsOf(walls);
  const own = new Set(run.ids);
  const half = segs.find((s) => own.has(s.id))?.half ?? mmToWorld(100) / 2;
  const weld = mmToWorld(WALL_WELD_MM);
  const atA = wallsAt(run.a, own, segs, weld);
  const atB = wallsAt(run.b, own, segs, weld);
  const back = { x: -u.x, y: -u.y };
  const side = (sign: 1 | -1) => {
    const n = { x: -u.y * sign, y: u.x * sign };
    return { a: faceInset(run.a, u, n, half, atA), b: faceInset(run.b, back, n, half, atB) };
  };
  return { front: side(1), back: side(-1) };
}

/** One wall's face length, world units, as the plan writes it on that side. */
export function wallFaceLength(wall: FloorMapShape, side: WallSideKey, walls: FloorMapShape[]): number | null {
  const c = wall.coordinates as LineCoordinates;
  if (typeof c?.x1 !== 'number') return null;
  const run = { ids: [wall.id], a: { x: c.x1, y: c.y1 }, b: { x: c.x2, y: c.y2 } };
  return faceLengths(run, walls)[side];
}

/** The walls a wall meets: those on its own plan. */
const planWallsOf = (wall: FloorMapShape, shapes: FloorMapShape[]) =>
  shapes.filter((s) => s.type === 'wall' && (!wall.planId || !s.planId || s.planId === wall.planId));

/** A wall's face length in whole mm, or null for a shape that is not a straight wall. */
export function wallFaceLengthMm(shapes: FloorMapShape[], wallId: string, side: WallSideKey): number | null {
  const wall = shapes.find((s) => s.id === wallId && s.type === 'wall');
  const length = wall ? wallFaceLength(wall, side, planWallsOf(wall, shapes)) : null;
  return length === null ? null : Math.round(worldToMm(length));
}

/**
 * The centre-line length (mm) that gives the face `side` the length `faceMM`. Moving the wall's
 * end keeps the corners' angles, so the difference between face and centre line stays.
 */
export function faceToCentreMm(shapes: FloorMapShape[], wallId: string, side: WallSideKey, faceMM: number): number | null {
  const wall = shapes.find((s) => s.id === wallId && s.type === 'wall');
  const c = wall?.coordinates as LineCoordinates | undefined;
  if (!wall || typeof c?.x1 !== 'number') return null;
  const face = wallFaceLength(wall, side, planWallsOf(wall, shapes));
  if (face === null) return null;
  return faceMM + worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1) - face);
}

/**
 * What the plan writes for a run: each face's length (or the centre line for c/c), how far the
 * faces stand out, and the face a room lies beside when only one does (the figure is read there).
 */
export function runFaces(
  run: { ids: string[]; a: Point; b: Point; face?: WallSideKey; onlyBesideRoom?: boolean },
  walls: FloorMapShape[],
  shapes: FloorMapShape[],
  planId: string | null,
  reference: DimensionReference,
): RunFaces {
  const L = Math.hypot(run.b.x - run.a.x, run.b.y - run.a.y);
  const lengths = reference === 'inside' ? faceLengths(run, walls) : { front: L, back: L };
  const piece = walls.find((w) => w.id === run.ids[0]);
  const halfThickness = piece ? mmToWorld(piece.thicknessMM ?? 100) / 2 : 0;
  let roomSide: WallSideKey | null = null;
  let roomOnFace = false;
  let anyRoom = false;
  if (piece) {
    // Seen from a → b of the run; the piece may point the other way.
    const c = piece.coordinates as LineCoordinates;
    const same = (c.x2 - c.x1) * (run.b.x - run.a.x) + (c.y2 - c.y1) * (run.b.y - run.a.y) >= 0;
    const beside = roomsBesideWall(piece, shapes, planId);
    const front = same ? beside.front : beside.back;
    const back = same ? beside.back : beside.front;
    anyRoom = !!(front || back);
    if (front && !back) roomSide = 'front';
    else if (back && !front) roomSide = 'back';
  }
  // A stretch between the walls standing on one side is that side's length, whatever lies opposite,
  // and written only where a room lies along it (no "2 920" outside the house under the bathroom).
  if (piece && run.face) {
    roomSide = run.face;
    const stretch = { ...piece, coordinates: { x1: run.a.x, y1: run.a.y, x2: run.b.x, y2: run.b.y } } as FloorMapShape;
    roomOnFace = !!roomsBesideWall(stretch, shapes, planId)[run.face];
  }
  // Walls drawn before any room: the stretches between the walls standing against them, not the bare side.
  const skip = !!run.face && (anyRoom ? !roomOnFace : !!run.onlyBesideRoom);
  return { ...lengths, halfThickness, roomSide, skip };
}
