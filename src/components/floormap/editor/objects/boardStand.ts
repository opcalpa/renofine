/**
 * "Ställ på kant" / "Lägg ner" (omdömesmodellen 30 nov): raising a board is the one choice its position cannot tell,
 * so it is a button in the row at the click and the 3D menu, not a hunt in the panel. Length × width × thickness stay;
 * lying or on the wall follows from where it stands (`boardMountOf`), so only "on edge" is stored.
 */
import type { FloorMapShape } from '../../types';
import { boardMeasures, boardMountOf, isBoardId, sizeForBoard } from '../../objectLibrary/boards';
import { objectSize, objectSizeUpdates } from './objectSize';
import { execute } from '../core/commands';
import { useFloorMapStore } from '../../store';

/** The board's state for the button: null when it is no board. */
export function boardStandOf(shape: FloorMapShape): 'edge' | 'flat' | null {
  if (!isBoardId(shape.metadata?.unifiedObjectId as string | undefined)) return null;
  const size = objectSize(shape);
  if (!size) return null;
  const mount = boardMountOf(shape, { width: size.width, depth: size.depth ?? 0, height: size.height ?? 0, bottom: size.bottom ?? 0 });
  return mount === 'edge' ? 'edge' : 'flat';
}

/** The updates that stand the board on edge, or lay it down; null when it is no board. */
export function boardStandUpdates(shape: FloorMapShape, shapes: FloorMapShape[]): Partial<FloorMapShape> | null {
  const size = objectSize(shape);
  if (!size || !isBoardId(shape.metadata?.unifiedObjectId as string | undefined)) return null;
  const dims = { width: size.width, depth: size.depth ?? 0, height: size.height ?? 0, bottom: size.bottom ?? 0 };
  const mount = boardMountOf(shape, dims);
  const next = mount === 'edge' ? 'lying' : 'edge';
  const updates = objectSizeUpdates(shape, sizeForBoard(next, boardMeasures(mount, dims)), shapes) ?? {};
  const metadata = { ...shape.metadata, ...updates.metadata, boardMount: next === 'edge' ? 'edge' : undefined };
  return { ...updates, metadata };
}

/** Stand every selected board on edge, or lay them down (as the first one goes). */
export function toggleBoardStand(ids: string[]): void {
  const shapes = useFloorMapStore.getState().shapes;
  for (const id of ids) {
    const shape = shapes.find((s) => s.id === id);
    const updates = shape ? boardStandUpdates(shape, shapes) : null;
    if (updates) execute('shape.update', { id, updates });
  }
}
