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

/**
 * Move the walls in `ids` by (dx, dy); every other wall's end that meets a
 * moved end goes along, so that wall stretches instead of letting go.
 * Returns the new coordinates of every wall that changed.
 */
export function stretchMove(
  shapes: FloorMapShape[],
  ids: Set<string>,
  dx: number,
  dy: number
): Map<string, LineCoordinates> {
  const out = new Map<string, LineCoordinates>();
  const moved = new Set<string>();
  const shift = (id: string, c: LineCoordinates, end: End) => {
    const key = `${id}:${end}`;
    if (moved.has(key)) return;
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
  return out;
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
  const walls = shapes.filter((s) => ids.includes(s.id) && lineOf(s));
  if (walls.length !== 1) return { dx, dy };
  const c = lineOf(walls[0])!;
  const skip = new Set([walls[0].id]);
  const joined =
    wallEndsAt(shapes, endPoint(c, 'start'), skip).length > 0 || wallEndsAt(shapes, endPoint(c, 'end'), skip).length > 0;
  if (!joined) return { dx, dy };
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (len === 0) return { dx, dy };
  const nx = -(c.y2 - c.y1) / len;
  const ny = (c.x2 - c.x1) / len;
  const along = dx * nx + dy * ny;
  return { dx: nx * along, dy: ny * along };
}

const COLLINEAR = Math.sin((2 * Math.PI) / 180);

/**
 * New coordinates when a wall gets a typed length. The end shared with fewer
 * walls moves; walls meeting it at an angle move whole with it (a rectangle
 * stays a rectangle), a wall continuing straight on just gives way.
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
  const moveEnd = wallEndsAt(shapes, b, skip).length <= wallEndsAt(shapes, a, skip).length;
  const from = moveEnd ? b : a;
  const anchor = moveEnd ? a : b;
  const u = { x: (from.x - anchor.x) / length, y: (from.y - anchor.y) / length };
  const target = { x: anchor.x + u.x * mmToWorld(lengthMM), y: anchor.y + u.y * mmToWorld(lengthMM) };
  const dx = target.x - from.x;
  const dy = target.y - from.y;

  const pushed = new Set<string>();
  for (const other of wallEndsAt(shapes, from, skip)) {
    const oc = lineOf(shapes.find((s) => s.id === other.id)!)!;
    const olen = Math.hypot(oc.x2 - oc.x1, oc.y2 - oc.y1);
    if (olen === 0) continue;
    const cross = Math.abs((u.x * (oc.y2 - oc.y1) - u.y * (oc.x2 - oc.x1)) / olen);
    if (cross > COLLINEAR) pushed.add(other.id);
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
