/**
 * Blanda färgerna (Carl 17 dec: "så att färgerna på alla markerade böcker på flera olika hyllor kan blandas, kanske en
 * knapp?"): every marked thing with books gets a new mix of covers, one Ångra step. A row of Böcker, a bookcase or a
 * built-in bookcase with books, and a wall shelf's own row of books.
 */
import type { FloorMapShape } from '../../types';
import { execute } from '../core/commands';
import { beginGesture, endGesture } from '../core/executor';
import { getObjectDef } from './objectModel';
import { BOOKS_DEF_ID, hasBooks, holdsBooks } from './shelfBooks';

const isBooks = (s: FloorMapShape) => getObjectDef(s)?.id === BOOKS_DEF_ID;

/** The things whose covers a shuffle of `selected` changes: books themselves, and the books in or on a shelf. */
export function booksToShuffle(selected: FloorMapShape[], shapes: FloorMapShape[]): FloorMapShape[] {
  const out = new Map<string, FloorMapShape>();
  for (const s of selected) {
    if (s.locked) continue;
    if (isBooks(s)) out.set(s.id, s);
    else if (holdsBooks(s) && hasBooks(s, shapes)) {
      const own = shapes.filter((b) => isBooks(b) && b.metadata?.onShelf === s.id);
      // A bookcase draws its own books; a wall shelf's are a row standing on it.
      if (own.length) for (const b of own) out.set(b.id, b);
      else out.set(s.id, s);
    }
  }
  return [...out.values()];
}

/** A new mix for each (inside its own Ångra step). `random` for tests. */
export function shuffleBooks(things: FloorMapShape[], label: string, random: () => number = Math.random): void {
  if (!things.length) return;
  beginGesture(label);
  for (const s of things) execute('shape.update', { id: s.id, updates: { metadata: { ...s.metadata, bookSeed: Math.floor(random() * 4294967296) } } });
  endGesture();
}
