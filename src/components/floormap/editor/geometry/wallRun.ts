/**
 * The straight run a wall is part of. Walls are split where another wall meets
 * them (rooms are found from shared end points), so one straight wall on the
 * drawing is often several pieces — Carl 2026-10-14: "är det nödvändigt att
 * det skapats 3 st olika objekt för en och samma vägg". The pieces stay
 * separate; this finds them so they can be selected and edited as one.
 */
import type { FloorMapShape, LineCoordinates } from '../../types';
import { phaseOf } from '../phase';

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

/** A straight stretch written as one length on the plan, and the pieces it is made of. */
export type DimensionRun = { ids: string[]; a: { x: number; y: number }; b: { x: number; y: number } };

/**
 * The lengths an architect writes: pieces of one straight wall are one length where nothing else
 * meets the joint (after "Slå ihop rum" the outer wall kept two figures, 2 600 and 2 681, at the
 * spot where the removed wall used to meet it). A joint where a third wall or a room boundary
 * meets keeps a figure per piece, as a chain.
 */
export function dimensionRuns(walls: FloorMapShape[], allWalls: FloorMapShape[], touch = 1): DimensionRun[] {
  const near = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y) <= touch;
  const meeting = (p: { x: number; y: number }) => allWalls.filter((w) => ends(w).some((e) => near(e, p))).length;
  const parent = walls.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      const di = direction(walls[i]), dj = direction(walls[j]);
      if (Math.abs(di.x * dj.x + di.y * dj.y) < PARALLEL) continue;
      const shared = ends(walls[i]).find((p) => ends(walls[j]).some((q) => near(p, q)));
      // Where the piece that goes meets the piece that stays, each keeps its own figure (Rivs on part of a wall).
      if (shared && meeting(shared) === 2 && phaseOf(walls[i]) === phaseOf(walls[j])) parent[root(i)] = root(j);
    }
  }
  const groups = new Map<number, number[]>();
  walls.forEach((_, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), i]));
  return [...groups.values()].map((idx) => {
    const u = direction(walls[idx[0]]);
    const pts = idx.flatMap((i) => ends(walls[i]));
    const along = (p: { x: number; y: number }) => p.x * u.x + p.y * u.y;
    const a = pts.reduce((m, p) => (along(p) < along(m) ? p : m));
    const b = pts.reduce((m, p) => (along(p) > along(m) ? p : m));
    return { ids: idx.map((i) => walls[i].id), a, b };
  });
}
