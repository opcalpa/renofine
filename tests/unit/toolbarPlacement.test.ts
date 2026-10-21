/**
 * Blind review 3b: the selected room's row lay over the neighbouring room's name. The row goes to
 * the room's free edge; with both edges taken, the one that covers least.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowTop } from '@/components/floormap/editor/toolbarPlacement';

const row = { height: 36, x0: 400, x1: 700 };
const anchor = { y: 300, bottom: 600 };

test('above the selection when nothing is in the way', () => {
  assert.equal(rowTop(anchor, row, 900), 300 - 84);
});

test('below when the neighbour’s name sits where the row would go above', () => {
  const hall = { x0: 520, y0: 220, x1: 580, y1: 240 };
  assert.equal(rowTop(anchor, row, 900, [hall]), 640);
});

test('names on both edges: the edge that covers least', () => {
  const small = { x0: 520, y0: 225, x1: 540, y1: 235 };
  const big = { x0: 400, y0: 640, x1: 700, y1: 676 };
  assert.equal(rowTop(anchor, row, 900, [small, big]), 216);
});

test('near the top it goes below, and a name far away changes nothing', () => {
  assert.equal(rowTop({ y: 40, bottom: 200 }, row, 900, [{ x0: 0, y0: 0, x1: 10, y1: 10 }]), 240);
});
