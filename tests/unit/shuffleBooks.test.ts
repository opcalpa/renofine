/**
 * Blanda bokfärgerna (Carl 17 dec: "färgerna på alla markerade böcker på flera olika hyllor kan blandas, kanske en
 * knapp?"): every marked thing with books gets a new mix, one Ångra puts them all back.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import { execute } from '@/components/floormap/editor/core/commands';
import { booksToShuffle, shuffleBooks } from '@/components/floormap/editor/objects/shuffleBooks';
import { objectGrammarContext } from '@/components/floormap/editor/objects/objectModel';
import type { FloorMapShape } from '@/components/floormap/types';

const memory = new Map<string, string>();
(globalThis as { localStorage?: Storage }).localStorage ??= {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() {
    return memory.size;
  },
} as Storage;

test('the marked books and bookcases get a new mix each, and one Ångra puts them back', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 }, currentPlanId: 'plan', shapes: [] });
  resetHistory();
  const put = (id: string, x: number, metadata?: Record<string, unknown>) => execute('object.place', { definitionId: id, center: { x, y: 300 }, rotation: 0, wallRelative: null, metadata })!.id as string;
  const a = put('decor_books', 100);
  const b = put('decor_books', 200);
  const shelf = put('furniture_bookshelf', 400, { books: true });
  const bare = put('furniture_bookshelf', 600);
  const shapes = getShapes();
  const pick = (ids: string[]) => shapes.filter((s) => ids.includes(s.id));
  const things = booksToShuffle(pick([a, b, shelf, bare]), shapes);
  assert.deepEqual(things.map((s) => s.id).sort(), [a, b, shelf].sort(), 'a bookcase without books has nothing to mix');
  const seed = (id: string) => objectGrammarContext(getShapes().find((s) => s.id === id)! as FloorMapShape).bookSeed;
  const before = [a, b, shelf].map(seed);
  let n = 0;
  shuffleBooks(things, 'Blanda bokfärgerna', () => [0.11, 0.52, 0.93][n++]);
  const after = [a, b, shelf].map(seed);
  after.forEach((s, i) => assert.notEqual(s, before[i]));
  assert.equal(new Set(after).size, 3);
  undo();
  assert.deepEqual([a, b, shelf].map(seed), before);
});
