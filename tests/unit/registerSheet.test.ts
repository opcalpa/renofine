/**
 * PDF import, sheets as layers: a second sheet of the same home is shifted
 * onto the plan by its walls, and a sheet of another home is not offered.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGISTER_MIN_FIT, registerSheet, type Line } from '@/lib/vectorPlan/register';

const rect = (x1: number, y1: number, x2: number, y2: number): Line[] => [
  { x1, y1, x2, y2: y1 }, { x1: x2, y1, x2, y2 }, { x1: x2, y1: y2, x2: x1, y2 }, { x1, y1: y2, x2: x1, y2: y1 },
];
// A 3-room flat, mm.
const flat: Line[] = [...rect(0, 0, 9000, 6000), { x1: 4000, y1: 0, x2: 4000, y2: 6000 }, { x1: 4000, y1: 3500, x2: 9000, y2: 3500 }];
const shift = (ls: Line[], dx: number, dy: number) => ls.map((l) => ({ x1: l.x1 + dx, y1: l.y1 + dy, x2: l.x2 + dx, y2: l.y2 + dy }));

test('the same walls drawn elsewhere on the paper are found at their shift', () => {
  const r = registerSheet(shift(flat, -1730, 380), flat);
  assert.ok(r);
  assert.ok(Math.abs(r.dx - 1730) <= 20 && Math.abs(r.dy + 380) <= 20, `${r.dx}, ${r.dy}`);
  assert.ok(r.fit > 0.95);
});

test('a sheet with a few extra and a few missing walls still lands', () => {
  const sheet = [...shift(flat.slice(0, 5), 500, 500), { x1: 1500, y1: 2000, x2: 1500, y2: 4000 }];
  const r = registerSheet(sheet, flat);
  assert.ok(r && r.fit >= REGISTER_MIN_FIT, `fit ${r?.fit}`);
  assert.ok(Math.abs(r!.dx + 500) <= 20 && Math.abs(r!.dy + 500) <= 20);
});

test('another home does not fit', () => {
  const other: Line[] = [...rect(0, 0, 5200, 7300), { x1: 2600, y1: 0, x2: 2600, y2: 2100 }, { x1: 0, y1: 4900, x2: 1700, y2: 4900 }];
  const r = registerSheet(other, flat);
  assert.ok(!r || r.fit < REGISTER_MIN_FIT, `fit ${r?.fit}`);
});

test('a sheet that also draws another floor beside the plan still lands on the plan it shares', () => {
  // The US set's E-100: the first floor A-101 has, and the basement beside it.
  const basement = shift([
    ...rect(0, 0, 12000, 8000),
    ...[4000, 8000].map((x) => ({ x1: x, y1: 0, x2: x, y2: 8000 })),
    { x1: 0, y1: 4000, x2: 12000, y2: 4000 },
  ], 0, 9000);
  const r = registerSheet(shift([...flat, ...basement], 700, -300), flat);
  assert.ok(r && r.fit >= REGISTER_MIN_FIT, `fit ${r?.fit}`);
  assert.ok(Math.abs(r!.dx + 700) <= 20 && Math.abs(r!.dy - 300) <= 20);
});
