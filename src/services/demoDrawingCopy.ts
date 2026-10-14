/**
 * The demo drawing copied into a visitor's own plan (saveDemoDrawing.ts).
 *
 * Copied, not moved: the demo's own shapes keep their ids, so every copied id
 * is replaced. References between shapes follow, because ids are UUIDs and are
 * swapped everywhere they occur. Links to the demo's room rows are dropped.
 */

import { v4 as uuidv4 } from 'uuid';
import type { FloorMapShape } from '@/components/floormap/types';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Fresh ids for the copy, with every reference between the shapes following along. */
export function copyShapesForNewPlan(shapes: FloorMapShape[], planId: string): FloorMapShape[] {
  const ownIds = new Set(shapes.map((s) => s.id));
  const fresh = new Map<string, string>();
  const json = JSON.stringify(shapes).replace(UUID, (id) => {
    if (!ownIds.has(id)) return id;
    if (!fresh.has(id)) fresh.set(id, uuidv4());
    return fresh.get(id)!;
  });
  return (JSON.parse(json) as FloorMapShape[]).map((s) => {
    const { roomId: _demoRoom, ...rest } = s;
    return { ...rest, planId };
  });
}

/**
 * What the visitor drew, out of everything on the demo's plan (Cowork F203).
 *
 * New and changed shapes are theirs; the demo's untouched apartment is not.
 * Anything a kept shape points at (the wall a door hangs on) comes along, or
 * the copy would hold doors on nothing. With nothing of their own the whole
 * plan goes: they pressed save on what they see.
 */
export function visitorShapes(shapes: FloorMapShape[], demoBaseline: ReadonlyMap<string, string>): FloorMapShape[] {
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const kept = new Set(
    shapes.filter((s) => demoBaseline.get(s.id) !== JSON.stringify(s)).map((s) => s.id)
  );
  if (kept.size === 0) return shapes;
  const queue = [...kept];
  while (queue.length) {
    const json = JSON.stringify(byId.get(queue.pop()!));
    for (const ref of json.match(UUID) ?? []) {
      if (byId.has(ref) && !kept.has(ref)) {
        kept.add(ref);
        queue.push(ref);
      }
    }
  }
  return shapes.filter((s) => kept.has(s.id));
}
