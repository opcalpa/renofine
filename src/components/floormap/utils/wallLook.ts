/**
 * Changing one face of a wall, the same from Väggdetaljer and from the wall's menu in 3D (En meny, tre vyer, 2 dec).
 * One place, so the wall's one-line colour code (plan label, worker view, 3D) follows the faces wherever the
 * change is made.
 */
import type { FloorMapShape, WallSideFinish } from '../types';
import { execute } from '../editor/core/commands';
import { sidesPaintLine, withSideFinish, type WallSideKey } from '../editor/geometry/wallSides';
import type { PaintSpec } from '@/lib/paintColour';

/** The wall's fields with one face's finish changed; on a face two rooms share, `roomId` is the room whose part it is. */
export function wallSideUpdates(
  wall: FloorMapShape,
  side: WallSideKey,
  patch: Partial<WallSideFinish>,
  roomId: string | null = null,
): Pick<FloorMapShape, 'sides' | 'treatmentColor'> {
  const sides = withSideFinish(wall, side, patch, roomId);
  // A code typed in the one-line field before the faces had any is left alone.
  const was = sidesPaintLine(wall.sides);
  const now = sidesPaintLine(sides);
  return { sides, treatmentColor: now ?? (wall.treatmentColor === was ? undefined : wall.treatmentColor) };
}

/** Paint one face (null = the room's colour again), one undo step. */
export function paintWallSide(wall: FloorMapShape, side: WallSideKey, hex: string | null, paint: PaintSpec | null, roomId: string | null = null): void {
  execute('shape.update', { id: wall.id, updates: wallSideUpdates(wall, side, { color: hex, paint }, roomId) });
}
