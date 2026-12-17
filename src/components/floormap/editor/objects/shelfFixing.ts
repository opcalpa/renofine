/**
 * Fäste on a shelf (Carl 17 dec): Dolda konsoler · Synliga konsoler · Skena. On rails the shelf stands a rail's depth
 * off the wall (standoffMM, which the wall rule keeps on every drag); off them it goes back against the wall. A shelf
 * here is a board lying on a wall above the floor. One pick, one Ångra.
 */
import type { FloorMapShape } from '../../types';
import { RAIL_GAP_MM, type ShelfFixing } from '../../objectLibrary/grammar/fixingRules';
import { worldFromWallRelative } from './objectModel';
import { objectSize } from './objectSize';
import { boardStandOf } from './boardStand';

export const fixingOf = (shape: FloorMapShape): ShelfFixing => (shape.metadata?.fixing === 'brackets' || shape.metadata?.fixing === 'rail' ? shape.metadata.fixing : 'hidden');

/** Whether it is a shelf on a wall: a board lying flat, on a wall, off the floor. */
export const isWallShelf = (shape: FloorMapShape): boolean =>
  boardStandOf(shape) === 'flat' && !!shape.wallRelative?.wallId && (objectSize(shape)?.bottom ?? 0) > 0;

/** What to write for the pick: the fixing, and on or off the rails the shelf's place against the wall. */
export function fixingUpdates(shape: FloorMapShape, fixing: ShelfFixing, shapes: FloorMapShape[]): Partial<FloorMapShape> {
  const metadata = { ...(shape.metadata ?? {}) } as Record<string, unknown>;
  if (fixing === 'hidden') delete metadata.fixing;
  else metadata.fixing = fixing;
  if (fixing !== 'rail') delete metadata.rail;
  const rel = shape.wallRelative;
  const want = fixing === 'rail' ? RAIL_GAP_MM : 0;
  const had = rel?.standoffMM ?? 0;
  const wall = rel ? shapes.find((s) => s.id === rel.wallId) : undefined;
  if (!rel || !wall || want === had) return { metadata: metadata as FloorMapShape['metadata'] };
  const sign = rel.perpendicularOffset >= 0 ? 1 : -1;
  const next = { ...rel, perpendicularOffset: rel.perpendicularOffset + sign * (want - had) };
  if (want) next.standoffMM = want;
  else delete next.standoffMM;
  const placed = worldFromWallRelative(next, wall);
  if (!placed) return { metadata: metadata as FloorMapShape['metadata'] };
  return { wallRelative: next, metadata: { ...metadata, placementX: placed.center.x, placementY: placed.center.y } as FloorMapShape['metadata'] };
}
