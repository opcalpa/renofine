/**
 * Dubbelklick = kedjan (Carl 27 okt, CLAUDE.md "Väggmodellen"): the walls that hang on from
 * one another end on end, as one drawn line. The chain runs on through a corner where two
 * walls meet and stops where three or more do: past such a joint every wall in the flat
 * would follow. A room boundary is no wall and is never part of one.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import { mmToWorld } from '../core/units';
import { WALL_WELD_MM } from './wallGraph';

type Point = { x: number; y: number };

const isChainWall = (s: FloorMapShape, planId: string | null) =>
  s.type === 'wall' &&
  !s.hidden &&
  s.metadata?.wallKind !== 'boundary' &&
  (!planId || !s.planId || s.planId === planId) &&
  typeof (s.coordinates as LineCoordinates | undefined)?.x1 === 'number';

const endsOf = (w: FloorMapShape): Point[] => {
  const c = w.coordinates as LineCoordinates;
  return [{ x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 }];
};

/** The ids of the chain `startId` belongs to, starting with it. */
export function wallChain(startId: string, shapes: FloorMapShape[], planId: string | null): string[] {
  const walls = shapes.filter((s) => isChainWall(s, planId));
  const start = walls.find((w) => w.id === startId);
  if (!start) return [startId];
  const weld = mmToWorld(WALL_WELD_MM);
  const at = (p: Point) => walls.filter((w) => endsOf(w).some((e) => Math.hypot(e.x - p.x, e.y - p.y) < weld));
  const chain = [start.id];
  const seen = new Set(chain);
  const queue = [start];
  while (queue.length) {
    const w = queue.shift()!;
    for (const end of endsOf(w)) {
      const meeting = at(end);
      if (meeting.length !== 2) continue;
      const next = meeting.find((o) => o.id !== w.id)!;
      if (seen.has(next.id)) continue;
      seen.add(next.id);
      chain.push(next.id);
      queue.push(next);
    }
  }
  return chain;
}
