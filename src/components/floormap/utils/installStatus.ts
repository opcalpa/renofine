import type { FloorMapShape } from '../types';

/**
 * One truth (granskning beslut 4): an object with a post in the room's list is
 * installed when that post is; only objects without a post keep the status on
 * the drawing.
 */
export function isShapeInstalled(shape: FloorMapShape, item: { install_status: string } | null | undefined): boolean {
  return item ? item.install_status === 'installed' : shape.metadata?.installStatus === 'installed';
}
