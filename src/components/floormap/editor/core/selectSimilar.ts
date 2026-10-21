/**
 * "Markera likadana" (planner-cad-basics-polish): from one thing, every thing
 * of the same kind — in its room, or on the whole plan. Objects match on their
 * library type, openings on their kind, walls on thickness and kind.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import { objectPlacement } from '../objects/objectModel';
import { roomAt } from '../geometry/objectRooms';

export type SimilarScope = 'room' | 'plan';

const onPlan = (s: FloorMapShape, planId: string | null) => !planId || !s.planId || s.planId === planId;

/** What makes two shapes "the same kind"; null = this shape has no kind to share. */
function kindKey(s: FloorMapShape): string | null {
  const objectId = s.metadata?.unifiedObjectId;
  if (typeof objectId === 'string') return `object:${objectId}`;
  if (s.type === 'opening') return `opening:${s.openingKind ?? 'door'}`;
  if (s.type === 'wall') return `wall:${s.thicknessMM ?? ''}:${s.metadata?.wallKind ?? ''}`;
  return null;
}

/** A point that says where the shape stands, for "which room is it in". */
function standPoint(s: FloorMapShape, shapes: FloorMapShape[]): { x: number; y: number } | null {
  if (typeof s.metadata?.unifiedObjectId === 'string') return objectPlacement(s).center;
  const line = (s.type === 'opening' && s.parentWallId ? shapes.find((w) => w.id === s.parentWallId) : s)?.coordinates as LineCoordinates | undefined;
  if (typeof line?.x1 === 'number') return { x: (line.x1 + line.x2) / 2, y: (line.y1 + line.y2) / 2 };
  return null;
}

/** The ids of every shape like `source` (itself included), in its room or on its plan. */
export function similarShapeIds(source: FloorMapShape, shapes: FloorMapShape[], planId: string | null, scope: SimilarScope): string[] {
  const key = kindKey(source);
  if (!key) return [source.id];
  const candidates = shapes.filter((s) => onPlan(s, planId) && !s.locked && !s.hidden && kindKey(s) === key);
  if (scope === 'plan') return candidates.map((s) => s.id);
  const rooms = shapes.filter((s) => s.type === 'room' && onPlan(s, planId));
  const at = standPoint(source, shapes);
  const home = at ? roomAt(at, rooms) : null;
  if (!home) return [source.id];
  return candidates
    .filter((s) => {
      const p = standPoint(s, shapes);
      return !!p && roomAt(p, rooms)?.id === home.id;
    })
    .map((s) => s.id);
}

/** Whether the menu should offer it: something of a kind, and more than one of it on the plan. */
export function hasSimilar(source: FloorMapShape, shapes: FloorMapShape[], planId: string | null): boolean {
  return similarShapeIds(source, shapes, planId, 'plan').length > 1;
}
