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
