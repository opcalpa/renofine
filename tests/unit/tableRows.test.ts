/**
 * PDF import: a title block's table is not walls. Furusundsgatan's layout (UX-rond 2026-12-04) has
 * a revision table under the kitchen: rows a text line apart, all from the table's left edge. Paired
 * into strips and joined with the facade wall they made a wall 1 040 mm thick. Partitions that start
 * together off one corridor are a room apart and stay walls. Millimetres.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableRows } from '@/lib/vectorPlan/tableRows';
import { toPlanWalls } from '@/lib/vectorPlan/planWalls';
import type { WallStrip } from '@/lib/vectorPlan/rooms';

const strip = (x1: number, y1: number, x2: number, y2: number, t = 120) => ({ x1, y1, x2, y2, thicknessMm: t }) as WallStrip;

test('the rows of a table under the facade are not walls, and the facade keeps its own thickness', () => {
  const facade = strip(10922, 8928, 15662, 8928, 180);
  // The offsets read from the layout's revision table (rows) and title fields below it.
  const rows = [8998, 9088, 9148, 9208, 9278, 9338, 9398, 9458, 9518, 9578, 9698, 9758].map((y) => strip(14219, y, 16218, y, 240));
  const fields = [10031, 10273, 10503, 10743, 10963].map((y) => strip(14219, y, 16218, y, 240));
  const found = tableRows([facade, ...rows, ...fields]);
  assert.equal(found.has(facade), false);
  for (const r of [...rows, ...fields]) assert.equal(found.has(r), true);
  const plan = toPlanWalls([facade, ...rows, ...fields], [], []);
  assert.ok(plan.walls.every((w) => w.thicknessMm <= 400), JSON.stringify(plan.walls.map((w) => w.thicknessMm)));
});

test('partitions starting together off one corridor wall stay walls', () => {
  const partitions = [0, 3000, 6000, 9000, 12000].map((x) => strip(x, 0, x, 3000));
  assert.equal(tableRows(partitions).size, 0);
});

test('a window symbol, four lines inside the wall, is not a table', () => {
  const window = [0, 60, 120, 180].map((y) => strip(0, y, 1200, y, 60));
  assert.equal(tableRows(window).size, 0);
});
