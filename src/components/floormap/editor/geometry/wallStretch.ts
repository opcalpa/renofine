/**
 * Walls stay joined when one of them moves (user test 14 Oct 2026, F27/F11).
 *
 * Dragging a whole wall used to move it alone: the corners opened and the
 * room stopped being a room. Typing a new length moved one corner, so a
 * rectangle became a trapezoid. Both now follow the CAD rule: a moved wall
 * drags the ends of the walls it is joined to, so those walls stretch; a
 * typed length pushes the wall at the far end, so a rectangle stays one.
 */

import { FloorMapShape, LineCoordinates } from '../../types';
import { mmToWorld } from '../core/units';
import { WALL_WELD_MM } from './wallGraph';

interface Point {
  x: number;
  y: number;
}

type End = 'start' | 'end';

const lineOf = (s: FloorMapShape): LineCoordinates | null =>
  s.type === 'wall' && s.coordinates && 'x1' in (s.coordinates as object) ? (s.coordinates as LineCoordinates) : null;

const endPoint = (c: LineCoordinates, end: End): Point => (end === 'start' ? { x: c.x1, y: c.y1 } : { x: c.x2, y: c.y2 });

/** Ends of other walls welded to `p` — the walls that meet there. */
export function wallEndsAt(shapes: FloorMapShape[], p: Point, skip: Set<string>): { id: string; end: End }[] {
  const weld = mmToWorld(WALL_WELD_MM);
  const ends: { id: string; end: End }[] = [];
  for (const s of shapes) {
    const c = lineOf(s);
    if (!c || skip.has(s.id)) continue;
    for (const end of ['start', 'end'] as const) {
      const q = endPoint(c, end);
      if (Math.hypot(q.x - p.x, q.y - p.y) < weld) ends.push({ id: s.id, end });
    }
  }
  return ends;
}

/** Within this of a wall's centre line, another wall's end stands on it as a T. */
const TEE_MM = 15;

/**
 * Ends of other walls standing on the line a→b between its ends (T stems),
 * with where along it they stand. Ends at a→b's own ends are corners, not
 * stems — `wallEndsAt` has those.
 */
export function teeStemsOn(
  shapes: FloorMapShape[],
  a: Point,
  b: Point,
  skip: Set<string>
): { id: string; end: End; t: number }[] {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L = Math.hypot(dx, dy);
  if (L === 0) return [];
  const ux = dx / L, uy = dy / L;
  const tol = Math.max(1, mmToWorld(TEE_MM));
  const weld = mmToWorld(WALL_WELD_MM);
  const out: { id: string; end: End; t: number }[] = [];
  for (const s of shapes) {
    const c = lineOf(s);
    if (!c || skip.has(s.id)) continue;
    for (const end of ['start', 'end'] as const) {
      const q = endPoint(c, end);
      const t = (q.x - a.x) * ux + (q.y - a.y) * uy;
      if (t <= weld || t >= L - weld) continue;
      if (Math.abs((q.x - a.x) * uy - (q.y - a.y) * ux) <= tol) out.push({ id: s.id, end, t: t / L });
    }
  }
  return out;
}

/** The walls whose centre line `p` stands on between their ends: the head of a T. */
function wallsUnder(shapes: FloorMapShape[], p: Point, skip: Set<string>): FloorMapShape[] {
  const tol = Math.max(1, mmToWorld(TEE_MM));
  const weld = mmToWorld(WALL_WELD_MM);
  return shapes.filter((s) => {
    const c = lineOf(s);
    if (!c || skip.has(s.id)) return false;
    const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    if (L === 0) return false;
    const ux = (c.x2 - c.x1) / L, uy = (c.y2 - c.y1) / L;
    const t = (p.x - c.x1) * ux + (p.y - c.y1) * uy;
    return t > weld && t < L - weld && Math.abs((p.x - c.x1) * uy - (p.y - c.y1) * ux) <= tol;
  });
}

const standsOnWall = (shapes: FloorMapShape[], p: Point, skip: Set<string>): boolean => wallsUnder(shapes, p, skip).length > 0;

/** `q` dropped square onto the line a→b. */
export function projectOnLine(q: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L2 = dx * dx + dy * dy;
  if (L2 === 0) return { ...a };
  const t = ((q.x - a.x) * dx + (q.y - a.y) * dy) / L2;
  return { x: a.x + dx * t, y: a.y + dy * t };
}

/**
 * Move the walls in `ids` by (dx, dy); every other wall's end that meets a
 * moved end goes along, so that wall stretches instead of letting go.
 * Returns the new coordinates of every wall that changed.
 */
export function stretchMove(
  shapes: FloorMapShape[],
  ids: Set<string>,
  dx: number,
  dy: number,
  /** Walls outside `ids` that may stretch: those joined when the drag began. A wall met on the way is never taken along. */
  joined?: ReadonlySet<string>
): Map<string, LineCoordinates> {
  const out = new Map<string, LineCoordinates>();
  const moved = new Set<string>();
  const shift = (id: string, c: LineCoordinates, end: End) => {
    const key = `${id}:${end}`;
    if (moved.has(key)) return;
    if (joined && !ids.has(id) && !joined.has(id)) return;
    moved.add(key);
    const cur = out.get(id) ?? { ...c };
    if (end === 'start') out.set(id, { ...cur, x1: cur.x1 + dx, y1: cur.y1 + dy });
    else out.set(id, { ...cur, x2: cur.x2 + dx, y2: cur.y2 + dy });
  };
  const byId = new Map(shapes.map((s) => [s.id, s]));
  for (const id of ids) {
    const s = byId.get(id);
    const c = s && lineOf(s);
    if (!c) continue;
    for (const end of ['start', 'end'] as const) {
      shift(id, c, end);
      for (const other of wallEndsAt(shapes, endPoint(c, end), ids)) {
        shift(other.id, lineOf(byId.get(other.id)!)!, other.end);
      }
    }
  }
  // Walls standing on a moved wall as a T go along across it; a move along
  // the wall's own line leaves them where they stand.
  for (const id of ids) {
    const s = byId.get(id);
    const c = s && lineOf(s);
    if (!c) continue;
    const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    if (len === 0) continue;
    const nx = -(c.y2 - c.y1) / len, ny = (c.x2 - c.x1) / len;
    const across = dx * nx + dy * ny;
    if (Math.abs(across) < 1e-9) continue;
    for (const stem of teeStemsOn(shapes, endPoint(c, 'start'), endPoint(c, 'end'), ids)) {
      const key = `${stem.id}:${stem.end}`;
      if (moved.has(key)) continue;
      if (joined && !joined.has(stem.id)) continue;
      moved.add(key);
      const cur = out.get(stem.id) ?? { ...lineOf(byId.get(stem.id)!)! };
      if (stem.end === 'start') out.set(stem.id, { ...cur, x1: cur.x1 + nx * across, y1: cur.y1 + ny * across });
      else out.set(stem.id, { ...cur, x2: cur.x2 + nx * across, y2: cur.y2 + ny * across });
    }
  }
  return out;
}

/**
 * A wall end dropped this near another wall's centre line lands on it, so the
 * wall graph sees the T (a grid snap at the wall's face would miss by half
 * its thickness). Ends at the other wall's own ends are left for the weld.
 */
export function seatOnWallLine(p: Point, shapes: FloorMapShape[], skip: Set<string> = new Set()): Point {
  const weld = mmToWorld(WALL_WELD_MM);
  let best: { q: Point; d: number } | null = null;
  for (const s of shapes) {
    const c = lineOf(s);
    if (!c || skip.has(s.id)) continue;
    const a = endPoint(c, 'start'), b = endPoint(c, 'end');
    if (Math.hypot(p.x - a.x, p.y - a.y) < weld || Math.hypot(p.x - b.x, p.y - b.y) < weld) return p;
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L === 0) continue;
    const t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L;
    if (t <= weld || t >= L - weld) continue;
    const q = projectOnLine(p, a, b);
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    const reach = mmToWorld((s.thicknessMM ?? 100) / 2 + WALL_WELD_MM);
    if (d > 0 && d <= reach && (!best || d < best.d)) best = { q, d };
  }
  return best ? best.q : p;
}

/**
 * The one wall a drag moves only along its normal: a single wall joined to
 * another at an end. The drag hint (F209) and the constraint ask the same.
 */
export function normalLockedWall(shapes: FloorMapShape[], ids: string[]): FloorMapShape | null {
  const walls = shapes.filter((s) => ids.includes(s.id) && lineOf(s));
  if (walls.length !== 1) return null;
  const c = lineOf(walls[0])!;
  const skip = new Set([walls[0].id]);
  // Joined at a corner, or standing on another wall as a T (a partition between two rooms): either
  // way a slide along itself pulls its end off the wall it meets, and the two rooms run together
  // (blind review våg 5: the kitchen took the bathroom's floor and "Ta bort Badrum?" came up).
  const joinedAt = (p: Point) => wallEndsAt(shapes, p, skip).length > 0 || standsOnWall(shapes, p, skip);
  const joined = joinedAt(endPoint(c, 'start')) || joinedAt(endPoint(c, 'end'));
  return joined && Math.hypot(c.x2 - c.x1, c.y2 - c.y1) > 0 ? walls[0] : null;
}

/**
 * A single wall joined to others slides only across itself: moving it along
 * its own line would just shear its neighbours (Floorplanner, SketchUp).
 */
export function constrainWallDrag(
  shapes: FloorMapShape[],
  ids: string[],
  dx: number,
  dy: number
): { dx: number; dy: number } {
  const wall = normalLockedWall(shapes, ids);
  if (!wall) return { dx, dy };
  const c = lineOf(wall)!;
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (len === 0) return { dx, dy };
  const nx = -(c.y2 - c.y1) / len;
  const ny = (c.x2 - c.x1) / len;
  const along = dx * nx + dy * ny;
  return { dx: nx * along, dy: ny * along };
}

const COLLINEAR = Math.sin((2 * Math.PI) / 180);

/**
 * The walls that carry `wallId`'s line on past its ends, straight on, end to end. A wall dragged
 * across itself takes them along: they are the same line of the room, and stretching only their
 * shared end tipped them askew (våg 4: the living room's right wall in the demo, in two pieces,
 * went slanted when the upper piece was dragged).
 */
export function straightContinuations(shapes: FloorMapShape[], wallId: string): Set<string> {
  const line = new Set([wallId]);
  const queue = [wallId];
  while (queue.length) {
    const id = queue.pop()!;
    const pc = lineOf(shapes.find((s) => s.id === id)!)!;
    const plen = Math.hypot(pc.x2 - pc.x1, pc.y2 - pc.y1);
    if (plen === 0) continue;
    for (const end of ['start', 'end'] as const) {
      for (const next of wallEndsAt(shapes, endPoint(pc, end), line)) {
        const nc = lineOf(shapes.find((s) => s.id === next.id)!)!;
        const nlen = Math.hypot(nc.x2 - nc.x1, nc.y2 - nc.y1);
        if (nlen === 0) continue;
        const cross = Math.abs(((pc.x2 - pc.x1) * (nc.y2 - nc.y1) - (pc.y2 - pc.y1) * (nc.x2 - nc.x1)) / (plen * nlen));
        if (cross <= COLLINEAR) {
          line.add(next.id);
          queue.push(next.id);
        }
      }
    }
  }
  return line;
}

/**
 * The walls a drag moves: a single wall joined to others slides across itself with its straight
 * continuations, so every room along that line stays square; anything else moves as selected.
 */
/**
 * The walls outside a selection that are joined to it now: an end on one of its ends, or a T on one of its walls.
 * Read when a drag begins, so the drag takes along what was joined and nothing it passes over on the way (Carl
 * 16 dec: a copy dragged across the plan took the original's walls with it).
 */
export function joinedWalls(shapes: FloorMapShape[], ids: Set<string>): Set<string> {
  const out = new Set<string>();
  for (const s of shapes) {
    if (!ids.has(s.id)) continue;
    const c = lineOf(s);
    if (!c) continue;
    for (const end of ['start', 'end'] as const) for (const o of wallEndsAt(shapes, endPoint(c, end), ids)) out.add(o.id);
    for (const stem of teeStemsOn(shapes, endPoint(c, 'start'), endPoint(c, 'end'), ids)) out.add(stem.id);
  }
  return out;
}

export function wallsDragged(shapes: FloorMapShape[], ids: string[]): Set<string> {
  const wall = normalLockedWall(shapes, ids);
  return wall ? new Set([...ids, ...straightContinuations(shapes, wall.id)]) : new Set(ids);
}

/**
 * New coordinates when a wall gets a typed length. The end shared with fewer
 * walls moves; walls meeting it at an angle move whole with it (a rectangle
 * stays a rectangle), a wall continuing straight on just gives way. An end
 * standing on another wall (a partition between two rooms) pushes that wall
 * the same way: it used to go straight through it (blind review 16 dec).
 */
export function setWallLength(
  shapes: FloorMapShape[],
  wallId: string,
  lengthMM: number
): Map<string, LineCoordinates> | null {
  const wall = shapes.find((s) => s.id === wallId);
  const c = wall && lineOf(wall);
  if (!c) return null;
  const a = endPoint(c, 'start');
  const b = endPoint(c, 'end');
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length === 0) return null;
  const skip = new Set([wallId]);
  // A wall passing the end counts as two: it goes on both ways, and more rooms lie along it than at a corner.
  const joins = (p: Point) => wallEndsAt(shapes, p, skip).length + 2 * wallsUnder(shapes, p, skip).length;
  const moveEnd = joins(b) <= joins(a);
  const from = moveEnd ? b : a;
  const anchor = moveEnd ? a : b;
  const u = { x: (from.x - anchor.x) / length, y: (from.y - anchor.y) / length };
  const target = { x: anchor.x + u.x * mmToWorld(lengthMM), y: anchor.y + u.y * mmToWorld(lengthMM) };
  const dx = target.x - from.x;
  const dy = target.y - from.y;

  const pushed = new Set<string>();
  for (const other of [...wallEndsAt(shapes, from, skip), ...wallsUnder(shapes, from, skip)]) {
    const oc = lineOf(shapes.find((s) => s.id === other.id)!)!;
    const olen = Math.hypot(oc.x2 - oc.x1, oc.y2 - oc.y1);
    if (olen === 0) continue;
    const cross = Math.abs((u.x * (oc.y2 - oc.y1) - u.y * (oc.x2 - oc.x1)) / olen);
    if (cross > COLLINEAR) pushed.add(other.id);
  }
  // A pushed wall's straight continuation goes with it: the whole line of the façade moves, or the
  // room beyond the corner is sheared into a trapezoid (blind review 21 okt: HALL under SOVRUM).
  const queue = [...pushed];
  while (queue.length) {
    const id = queue.pop()!;
    const pc = lineOf(shapes.find((s) => s.id === id)!)!;
    const plen = Math.hypot(pc.x2 - pc.x1, pc.y2 - pc.y1);
    if (plen === 0) continue;
    for (const end of ['start', 'end'] as const) {
      for (const next of wallEndsAt(shapes, endPoint(pc, end), new Set([wallId, ...pushed]))) {
        const nc = lineOf(shapes.find((s) => s.id === next.id)!)!;
        const nlen = Math.hypot(nc.x2 - nc.x1, nc.y2 - nc.y1);
        if (nlen === 0) continue;
        const cross = Math.abs(((pc.x2 - pc.x1) * (nc.y2 - nc.y1) - (pc.y2 - pc.y1) * (nc.x2 - nc.x1)) / (plen * nlen));
        if (cross <= COLLINEAR) {
          pushed.add(next.id);
          queue.push(next.id);
        }
      }
    }
  }
  // The typed wall's own end is welded to the pushed walls, so it follows too.
  const out = stretchMove(shapes, pushed, dx, dy);
  const own = out.get(wallId) ?? { ...c };
  out.set(
    wallId,
    moveEnd ? { ...own, x2: c.x2 + dx, y2: c.y2 + dy } : { ...own, x1: c.x1 + dx, y1: c.y1 + dy }
  );
  // Straight continuations at `from` give way: only their shared end moves.
  for (const other of wallEndsAt(shapes, from, skip)) {
    if (pushed.has(other.id) || out.has(other.id)) continue;
    const oc = lineOf(shapes.find((s) => s.id === other.id)!)!;
    out.set(
      other.id,
      other.end === 'start' ? { ...oc, x1: oc.x1 + dx, y1: oc.y1 + dy } : { ...oc, x2: oc.x2 + dx, y2: oc.y2 + dy }
    );
  }
  return out;
}
