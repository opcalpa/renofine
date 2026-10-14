/**
 * PDF import, wall views: an elevation is a floor line with a ceiling line a
 * room's height above it and a wall at an end; its cabinets are columns of
 * fronts, its tiles a band from the floor. A plan's wall pair is no elevation.
 * Page units at 1:20 (1 pt = 7.06 mm).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findElevations } from '@/lib/vectorPlan/elevations';
import type { Segment } from '@/lib/vectorPlan/segments';

const MM = (25.4 / 72) * 20;
const pt = (mm: number) => mm / MM;
const seg = (x1: number, y1: number, x2: number, y2: number): Segment => ({ x1, y1, x2, y2, layer: '' });
const rect = (x0: number, y0: number, x1: number, y1: number): Segment[] => {
  const loop = { w: x1 - x0, h: y1 - y0 };
  return [seg(x0, y0, x1, y0), seg(x1, y0, x1, y1), seg(x1, y1, x0, y1), seg(x0, y1, x0, y0)].map((s) => ({ ...s, loop }));
};
const grid = { cell: 24, cols: 100, rows: 100 };

/** A 3 m wall seen from the room, 2.7 m high, floor at y = 600 pt. */
function frame(x0 = 100, widthMm = 3000, heightMm = 2700): Segment[] {
  const x1 = x0 + pt(widthMm), floor = 600, top = floor - pt(heightMm);
  return [seg(x0 - 10, floor, x1 + 10, floor), seg(x0, top, x1, top), seg(x0, floor, x0, top), seg(x1, floor, x1, top)];
}

/** Base cabinets from the floor to 880 with a worktop, wall cabinets 1500–2300. */
function kitchen(x0 = 100): Segment[] {
  const floor = 600, y = (mm: number) => floor - pt(mm);
  const out: Segment[] = [];
  for (let i = 0; i < 4; i++) {
    const a = x0 + pt(i * 600), b = x0 + pt((i + 1) * 600);
    out.push(...rect(a, y(480), b, y(80)), ...rect(a, y(880), b, y(480)), ...rect(a, y(2300), b, y(1500)));
  }
  out.push(...rect(x0, y(900), x0 + pt(2400), y(880)));
  return out;
}

test('a kitchen elevation: its width, five columns of fronts read as cabinets, the worktop', () => {
  const views = findElevations([...frame(), ...kitchen()], [], grid, MM);
  assert.equal(views.length, 1);
  const v = views[0];
  assert.ok(Math.abs(v.widthMm - 3000) <= 10, `width ${v.widthMm}`);
  assert.equal(v.boxes.filter((b) => b.kind === 'base').length, 4);
  assert.equal(v.boxes.filter((b) => b.kind === 'wall').length, 4);
  assert.equal(v.boxes.filter((b) => b.kind === 'worktop').length, 1);
  const base = v.boxes.find((b) => b.kind === 'base')!;
  assert.ok(Math.abs(base.bottomMm - 80) <= 10 && Math.abs(base.topMm - 880) <= 10, `${base.bottomMm}–${base.topMm}`);
  assert.equal(base.fronts, 2);
});

test('a tiled wall: the band reaches the top tile row', () => {
  const floor = 600, rows: Segment[] = [];
  for (let mm = 100; mm <= 2100; mm += 100) rows.push(seg(100, floor - pt(mm), 100 + pt(3000), floor - pt(mm)));
  // Something stands on the floor so the view counts even without cabinets.
  const views = findElevations([...frame(), ...rows, ...rect(150, floor - pt(400), 200, floor), ...rect(300, floor - pt(400), 360, floor)], [], grid, MM);
  assert.equal(views.length, 1);
  assert.ok(Math.abs((views[0].tileTopMm ?? 0) - 2100) <= 20, `tile ${views[0].tileTopMm}`);
});

test("a plan's wall pair a room's depth apart is not an elevation", () => {
  const t = pt(150), floor = 600, top = floor - pt(2700), x1 = 100 + pt(3000);
  const plan = [
    seg(100, floor, x1, floor), seg(100, floor + t, x1, floor + t),
    seg(100, top, x1, top), seg(100, top - t, x1, top - t),
    seg(100, floor, 100, top), seg(x1, floor, x1, top),
    ...rect(150, floor - pt(600), 150 + pt(2000), floor),
    ...rect(160 + pt(2000), floor - pt(600), 160 + pt(2600), floor),
  ];
  assert.equal(findElevations(plan, [], grid, MM).length, 0);
});

test('two long lines without a wall at either end are not an elevation', () => {
  const floor = 600, top = floor - pt(2700);
  const lines = [seg(100, floor, 100 + pt(3000), floor), seg(100, top, 100 + pt(3000), top), ...kitchen()];
  assert.equal(findElevations(lines, [], grid, MM).length, 0);
});
