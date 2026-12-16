/**
 * A drawing let go on top of another drawing's rooms stops beside them (Carl 16 dec, Gotlandsgatan: a copy of the
 * whole home dropped half over the original cut the original's rooms in pieces). Rooms never lie on top of each
 * other, so the rooms the walls make where it lands would be wrong either way: the dragged part goes on in the
 * direction it was dragged until its rooms lie clear, the way a hand slides a sheet off another.
 *
 * Pure: the select tool moves the shapes, the unit tests read the shift.
 */
import type { FloorMapShape } from '../../types';
import polygonClipping, { type Polygon } from 'polygon-clipping';
import { mmToWorld } from '../core/units';

type Pt = { x: number; y: number };

const STEP_MM = 250;
/** Two rooms sharing less than this lie side by side (a drawing tolerance), not on top of each other. */
const TOUCH_MM2 = 10_000 * 10;
const TRIES = 120;

const pointsOf = (s: FloorMapShape): Pt[] => (s.coordinates as { points?: Pt[] })?.points ?? [];
const shifted = (room: FloorMapShape, dx: number, dy: number): FloorMapShape =>
  ({ ...room, coordinates: { points: pointsOf(room).map((p) => ({ x: p.x + dx, y: p.y + dy })) } }) as FloorMapShape;

/**
 * How far the dragged shapes must go on for their rooms to lie clear of every other room on the plan, or null
 * when they already do (or carry no room). Goes on in the drag's own direction; only when that never clears, the three others.
 */
export function clearOfOtherRooms(
  shapes: FloorMapShape[],
  movedIds: string[],
  planId: string | null,
  dir: Pt
): Pt | null {
  const moved = new Set(movedIds);
  const onPlan = (s: FloorMapShape) => !planId || !s.planId || s.planId === planId;
  const rooms = shapes.filter((s) => s.type === 'room' && onPlan(s) && !s.metadata?.detached && pointsOf(s).length >= 3);
  const mine = rooms.filter((r) => moved.has(r.id));
  const others = rooms.filter((r) => !moved.has(r.id));
  if (!mine.length || !others.length) return null;
  const poly = (r: FloorMapShape): Polygon => [pointsOf(r).map((p) => [p.x, p.y] as [number, number])];
  const area = (ring: [number, number][]) => Math.abs(ring.reduce((a, [px, py], i) => {
    const [qx, qy] = ring[(i + 1) % ring.length];
    return a + px * qy - qx * py;
  }, 0)) / 2;
  const touch = mmToWorld(1) * mmToWorld(1) * TOUCH_MM2;
  const theirs = others.map(poly);
  const clashes = (dx: number, dy: number) =>
    mine.some((r) => {
      const p = poly(shifted(r, dx, dy));
      return theirs.some((q) => {
        try {
          return polygonClipping.intersection(p, q).some((m) => area(m[0]) > touch);
        } catch {
          return false;
        }
      });
    });
  if (!clashes(0, 0)) return null;
  const len = Math.hypot(dir.x, dir.y);
  const main = len > 0 ? { x: dir.x / len, y: dir.y / len } : { x: 1, y: 0 };
  const ways = [main, { x: -main.y, y: main.x }, { x: main.y, y: -main.x }, { x: -main.x, y: -main.y }];
  const step = mmToWorld(STEP_MM);
  for (const w of ways) {
    for (let i = 1; i <= TRIES; i++) {
      const dx = w.x * step * i, dy = w.y * step * i;
      if (!clashes(dx, dy)) return { x: dx, y: dy };
    }
  }
  return null;
}
