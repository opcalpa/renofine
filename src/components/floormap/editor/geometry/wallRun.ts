/**
 * The straight run a wall is part of. Walls are split where another wall meets
 * them (rooms are found from shared end points), so one straight wall on the
 * drawing is often several pieces — Carl 2026-10-14: "är det nödvändigt att
 * det skapats 3 st olika objekt för en och samma vägg". The pieces stay
 * separate; this finds them so they can be selected and edited as one.
 */
import type { FloorMapShape, LineCoordinates } from '../../types';

const PARALLEL = 0.9995;
const SAME_THICKNESS_MM = 5;

const ends = (w: FloorMapShape) => {
  const c = w.coordinates as LineCoordinates;
  return [
    { x: c.x1, y: c.y1 },
    { x: c.x2, y: c.y2 },
  ];
};

const direction = (w: FloorMapShape) => {
  const [a, b] = ends(w);
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
};

/** Ids of every wall in `wall`'s straight run (itself included), joined end to end. */
export function straightRun(wall: FloorMapShape, shapes: FloorMapShape[], touch = 1): string[] {
  const walls = shapes.filter((s) => s.type === 'wall' && (!wall.planId || !s.planId || s.planId === wall.planId));
  const u = direction(wall);
  const thickness = wall.thicknessMM ?? 150;
  const inRun = (w: FloorMapShape) => {
    const v = direction(w);
    return Math.abs(u.x * v.x + u.y * v.y) >= PARALLEL && Math.abs((w.thicknessMM ?? 150) - thickness) <= SAME_THICKNESS_MM;
  };
  const run = new Set([wall.id]);
  const queue = [wall];
  while (queue.length) {
    const w = queue.pop()!;
    for (const p of ends(w)) {
      for (const n of walls) {
        if (run.has(n.id) || !inRun(n)) continue;
        if (ends(n).some((q) => Math.hypot(q.x - p.x, q.y - p.y) <= touch)) {
          run.add(n.id);
          queue.push(n);
        }
      }
    }
  }
  return [...run];
}
