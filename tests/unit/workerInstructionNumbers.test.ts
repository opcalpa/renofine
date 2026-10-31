/** The worker's numbered instructions (work-instructions-callout-layer steg 2). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numberedInstructions } from '@/components/worker/instructionNumbers';
import type { FloorPlanObject, WallObject } from '@/components/worker/roomObjectShared';

const base = { category: 'kitchen', subtype: null, installStatus: 'planned', productLink: null, quantity: null };
const floor = (id: string, x: number, y: number, notes: string | null, roomId = 'r'): FloorPlanObject => ({ ...base, id, title: id, roomId, notes, x, y });
const wall = (id: string, wallId: string, d: number, notes: string | null): WallObject =>
  ({ ...base, id, title: id, roomId: 'r', notes, wallId, distanceFromWallStart: d, elevationBottom: 0, width: 100, height: 100 });

test('only the room’s objects with a written instruction are numbered: floor in reading order, then walls', () => {
  const list = numberedInstructions('r',
    [floor('low', 0, 50, 'el'), floor('high', 10, 0, 'vatten'), floor('none', 0, 0, '  '), floor('other', 0, 0, 'x', 'q')],
    [wall('w2', 'b', 0, 'uttag'), wall('w1', 'a', 500, 'spot')]);
  assert.deepEqual(list.map((i) => [i.n, i.id]), [[1, 'high'], [2, 'low'], [3, 'w1'], [4, 'w2']]);
});

test('a translated instruction reads in the worker’s language and keeps the text as written', () => {
  const o = { ...floor('a', 0, 0, 'Förbered el'), translatedNotes: 'Przygotuj prąd' };
  const [i] = numberedInstructions('r', [o], []);
  assert.equal(i.text, 'Przygotuj prąd');
  assert.equal(i.original, 'Förbered el');
  assert.equal(numberedInstructions('r', [floor('b', 0, 0, 'el')], [])[0].original, undefined);
});
