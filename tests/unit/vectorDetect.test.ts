/**
 * PDF import, the drawing-to-rooms core: walls drawn as two parallel face
 * lines pair into wall strips, a door gap with its swing is closed so the
 * rooms stay rooms (without one it is a passage and the spaces are one), a
 * room with no way in is a shaft, and the sheet's frame is not a wall. Synthetic plans in
 * millimetres (mmPerUnit = 1), so the expected areas are exact up to the
 * 20 mm fill raster.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectPlan, polygonArea } from '@/lib/vectorPlan/rooms';
import type { Segment } from '@/lib/vectorPlan/segments';

const seg = (x1: number, y1: number, x2: number, y2: number): Segment => ({ x1, y1, x2, y2, layer: '' });
const rect = (x1: number, y1: number, x2: number, y2: number): Segment[] => [
  seg(x1, y1, x2, y1),
  seg(x2, y1, x2, y2),
  seg(x2, y2, x1, y2),
  seg(x1, y2, x1, y1),
];
const PAGE = { width: 20000, height: 20000 };
const m2 = (a: number) => a / 1e6;

/**
 * A door swing as a PDF draws it: the open leaf, and the arc as short strokes
 * (a curve reaches the reader flattened). Hinge at (hx, hy), leaf `width` long,
 * swinging from the closed position along `closed` to the open one along `open`.
 */
function swing(hx: number, hy: number, width: number, closed: [number, number], open: [number, number]): Segment[] {
  const out: Segment[] = [seg(hx, hy, hx + open[0] * width, hy + open[1] * width)];
  const a0 = Math.atan2(closed[1], closed[0]);
  let a1 = Math.atan2(open[1], open[0]);
  if (a1 - a0 > Math.PI) a1 -= 2 * Math.PI;
  if (a0 - a1 > Math.PI) a1 += 2 * Math.PI;
  const steps = 8;
  for (let i = 0; i < steps; i++) {
    const t0 = a0 + ((a1 - a0) * i) / steps;
    const t1 = a0 + ((a1 - a0) * (i + 1)) / steps;
    out.push(seg(hx + Math.cos(t0) * width, hy + Math.sin(t0) * width, hx + Math.cos(t1) * width, hy + Math.sin(t1) * width));
  }
  return out;
}

/**
 * Two rooms in a row, 150 mm walls: A inside 150..4150 × 150..3150 (12 m²),
 * B inside 4300..7150 × 150..3150 (8.55 m²), a 900 mm door between them at
 * y 1000..1900 swinging into A. A room nobody can walk into is a shaft, so
 * the door is what makes both of them rooms.
 */
function twoRooms(): Segment[] {
  const from = 1000, to = 1900;
  return [
    ...rect(0, 0, 7300, 3300),
    // A, its right face opened at the door
    seg(150, 150, 4150, 150), seg(4150, 3150, 150, 3150), seg(150, 3150, 150, 150),
    seg(4150, 150, 4150, from), seg(4150, to, 4150, 3150),
    // B, its left face opened the same way
    seg(4300, 150, 7150, 150), seg(7150, 150, 7150, 3150), seg(7150, 3150, 4300, 3150),
    seg(4300, 3150, 4300, to), seg(4300, from, 4300, 150),
    // jambs
    seg(4150, from, 4300, from), seg(4150, to, 4300, to),
    // leaf hinged at the top jamb, closed across the opening, open into A
    ...swing(4150, from, to - from, [0, 1], [-1, 0]),
  ];
}

test('two rooms drawn with double wall lines are found with their areas', () => {
  const plan = detectPlan(twoRooms(), [], 1, PAGE);
  const areas = plan.rooms.map((r) => m2(r.areaMm2)).sort((a, b) => a - b);
  assert.equal(areas.length, 2, areas.join(', '));
  assert.ok(Math.abs(areas[0] - 8.55) / 8.55 < 0.03, `B ${areas[0]}`);
  assert.ok(Math.abs(areas[1] - 12) / 12 < 0.03, `A ${areas[1]}`);
  assert.ok(plan.walls.length >= 4, `walls ${plan.walls.length}`);
});

test('the swing closes the door gap: two rooms, not one', () => {
  // (`doors` lists dashed thresholds only; a bridged gap becomes an opening later, in toPlanWalls.)
  const plan = detectPlan(twoRooms(), [], 1, PAGE);
  assert.equal(plan.rooms.length, 2, plan.rooms.map((r) => m2(r.areaMm2)).join(', '));
});

test('without a swing the same opening is a passage, and the two spaces are one room', () => {
  const noSwing = twoRooms().slice(0, -9);
  const plan = detectPlan(noSwing, [], 1, PAGE);
  assert.ok(plan.rooms.length <= 1, plan.rooms.map((r) => m2(r.areaMm2)).join(', '));
});

test('the drawing frame around the sheet is not a wall that walls the plan out', () => {
  const framed = [...twoRooms(), ...rect(-2000, -2000, 19000, 19000)];
  const plan = detectPlan(framed, [], 1, { width: 21000, height: 21000 });
  assert.equal(plan.rooms.length, 2);
});

test('a room smaller than the minimum (a shaft) is not a room', () => {
  const segments = [...rect(0, 0, 1000, 1000), ...rect(150, 150, 850, 850)];
  const plan = detectPlan(segments, [], 1, PAGE);
  assert.equal(plan.rooms.length, 0);
});

test('polygonArea is the shoelace area, either winding', () => {
  const sq = [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 2000, y: 1000 }, { x: 0, y: 1000 }];
  assert.equal(polygonArea(sq), 2_000_000);
  assert.equal(polygonArea([...sq].reverse()), 2_000_000);
});
