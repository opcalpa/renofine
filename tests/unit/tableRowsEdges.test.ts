/**
 * The table rule's edges (code review 6 Dec on fe850a23): a thick facade with a window symbol of five
 * lines is a wall, not a table; a table whose left edge falls on a rounding boundary, or whose rows are
 * drawn a hair off vertical either way, is still one table. Millimetres.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableRows } from '@/lib/vectorPlan/tableRows';
import type { WallStrip } from '@/lib/vectorPlan/rooms';

const strip = (x1: number, y1: number, x2: number, y2: number, t = 120) => ({ x1, y1, x2, y2, thicknessMm: t }) as WallStrip;

test('a facade 700 mm thick with a window symbol of five lines is not a table', () => {
  const window = [0, 160, 320, 480, 640].map((y) => strip(1000, y, 2200, y, 120));
  assert.equal(tableRows(window).size, 0);
});

test('a table whose rows start either side of a rounding boundary is still one table', () => {
  // 14 234 and 14 236 fall in different 30 mm buckets.
  const rows = [0, 70, 140, 210, 280, 350, 420].map((y, i) => strip(i % 2 ? 14234 : 14236, 9000 + y, 16218, 9000 + y, 240));
  assert.equal(tableRows(rows).size, rows.length);
});

test('a table drawn a hair off vertical, leaning both ways, is still one table', () => {
  const rows = [0, 70, 140, 210, 280, 350, 420].map((x, i) => strip(9000 + x, 1000, 9000 + x + (i % 2 ? 0.01 : -0.01), 3000, 240));
  assert.equal(tableRows(rows).size, rows.length);
});
