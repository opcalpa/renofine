/**
 * Böcker on a shelf (Carl 16–17 dec: "placera ut böcker på / i hyllorna"; "automatiskt kunna populera hyllplan och
 * bokhyllor ... i deras egenskaper? en toggle"): a fact about the shelf, Ja or Nej in its Detaljer.
 *
 * A bookcase or a built-in bookcase draws its books itself (`metadata.books`, grammar shelfBookRows), so they follow
 * its size, its shelves and every move. A wall shelf is a board (diy-object-is-a-board) that draws nothing over its
 * top: its books are a row of Böcker standing on it, marked as its own (`metadata.onShelf`) so Nej takes them away.
 */
import type { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { execute } from '../core/commands';
import { beginGesture, endGesture } from '../core/executor';
import { getObjectDef, objectPlacement } from './objectModel';
import { objectSize, sizeMetadata } from './objectSize';

export const BOOKS_DEF_ID = 'decor_books';
const BOARD_SHELF_ID = 'board_shelf';
const BOOK_MM = 240;
const BOOK_DEPTH_MM = 200;
const MIN_ROW_MM = 120;

export interface BookRow {
  center: { x: number; y: number };
  rotation: number;
  width: number;
  depth: number;
  height: number;
  bottom: number;
}

const drawsOwnBooks = (shape: FloorMapShape) => {
  const kind = getObjectDef(shape)?.grammar?.kind;
  return kind === 'shelf' || kind === 'builtin';
};
const isWallShelf = (shape: FloorMapShape) => getObjectDef(shape)?.id === BOARD_SHELF_ID;

/** Whether the shelf has the Böcker row: a bookcase, a built-in bookcase or a wall shelf. */
export const holdsBooks = (shape: FloorMapShape) => drawsOwnBooks(shape) || isWallShelf(shape);

/** Whether the shelf holds books now. */
export function hasBooks(shape: FloorMapShape, shapes: FloorMapShape[]): boolean {
  if (drawsOwnBooks(shape)) return shape.metadata?.books === true;
  return shapes.some((s) => s.metadata?.onShelf === shape.id);
}

/** A wall shelf's row of books, on top with some board free at each end, in the plan's world units; null when none fits. */
export function wallShelfBooks(shape: FloorMapShape): BookRow | null {
  const size = objectSize(shape);
  if (!isWallShelf(shape) || !size?.width || !size.depth || !size.height) return null;
  const { width: w, depth: d, height: h } = size;
  const margin = Math.max(60, w * 0.12);
  const wide = w - 2 * margin;
  const depth = Math.min(BOOK_DEPTH_MM, d - 20);
  if (wide < MIN_ROW_MM || depth < 60) return null;
  const { center, rotation } = objectPlacement(shape);
  const rad = (rotation * Math.PI) / 180;
  const k = worldPerMm();
  // Books stand at the back, against the wall.
  const back = -d / 2 + 10 + depth / 2;
  return {
    center: { x: center.x - Math.sin(rad) * back * k, y: center.y + Math.cos(rad) * back * k },
    rotation,
    width: Math.round(wide),
    depth: Math.round(depth),
    height: BOOK_MM,
    bottom: Math.round((size.bottom ?? 0) + h),
  };
}

/** Böcker Ja or Nej, one undo step. */
export function setBooks(shape: FloorMapShape, on: boolean, shapes: FloorMapShape[]): void {
  if (drawsOwnBooks(shape)) {
    execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, books: on || undefined } } });
    return;
  }
  beginGesture(on ? 'Böcker på hyllan' : 'Ta bort böckerna');
  const mine = shapes.filter((s) => s.metadata?.onShelf === shape.id).map((s) => s.id);
  if (mine.length) execute('shape.delete', { ids: mine });
  const row = on ? wallShelfBooks(shape) : null;
  if (row) {
    execute('object.place', {
      definitionId: BOOKS_DEF_ID,
      center: row.center,
      rotation: row.rotation,
      metadata: { ...sizeMetadata({ width: row.width, depth: row.depth, height: row.height }), elevationBottom: row.bottom, onShelf: shape.id },
    });
  }
  endGesture();
}
