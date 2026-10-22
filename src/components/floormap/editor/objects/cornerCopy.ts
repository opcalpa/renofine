/**
 * Where a copy of a wall-hosted unit goes when its own wall is full: round
 * the corner the row ends in, against the next wall, through the palette's
 * own placement (snap, settle along the wall, wall coupling). Before, Cmd+D
 * on a full 1 900 wall offset the copy by its width through the wall: free,
 * not "mot vägg", and Mängder still counted skirting behind it (Code varv 4,
 * F409/F407).
 */
import { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { computeObjectPlacement, type ObjectPlacement } from './placeObject';
import { wallEndInsetsMM } from './objectModel';

export function cornerCopyPlacement(original: FloorMapShape, shapes: FloorMapShape[]): ObjectPlacement | null {
  const rel = original.wallRelative;
  const definitionId = original.metadata?.unifiedObjectId as string | undefined;
  if (!rel || !definitionId) return null;
  const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
  const c = wall?.coordinates as { x1: number; y1: number; x2: number; y2: number } | undefined;
  if (!wall || !c || typeof c.x1 !== 'number') return null;
  const k = worldPerMm();
  const length = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (length === 0) return null;
  const u = { x: (c.x2 - c.x1) / length, y: (c.y2 - c.y1) / length };
  const n = { x: -u.y, y: u.x };
  const insets = wallEndInsetsMM(wall, shapes.filter((s) => s.type === 'wall'));
  // The room side of the wall, and the unit's back on it.
  const side = rel.perpendicularOffset + rel.depth / 2 >= 0 ? 1 : -1;
  const backPerp = side > 0 ? rel.perpendicularOffset : rel.perpendicularOffset + rel.depth;
  const ends = [
    { along: length / k - insets.end, dir: 1 },
    { along: insets.start, dir: -1 },
  ];
  for (const end of ends) {
    // Against the wall at that corner, just beside the row's depth.
    const along = end.along - end.dir * (rel.depth / 2);
    const perp = backPerp + side * (rel.depth + rel.width / 2);
    const at = {
      x: c.x1 + (along * u.x + perp * n.x) * k,
      y: c.y1 + (along * u.y + perp * n.y) * k,
    };
    const placement = computeObjectPlacement(definitionId, at);
    if (placement?.wallRelative && placement.wallRelative.wallId !== rel.wallId) return placement;
  }
  return null;
}
