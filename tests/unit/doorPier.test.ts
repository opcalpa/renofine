/**
 * PDF import, two doors side by side with a 200 mm pier between them and no
 * swings drawn (an el-plan leaves them out). The pier's faces are shorter than
 * any wall face and its front is swallowed by the thresholds' dashes, so the
 * rooms behind both doors ran into the corridor and into each other through it
 * (Furusundsgatan's el-plan, 2026-10-19). Millimetres.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectPlan } from '@/lib/vectorPlan/rooms';
import type { Segment } from '@/lib/vectorPlan/segments';

const seg = (x1: number, y1: number, x2: number, y2: number): Segment => ({ x1, y1, x2, y2, layer: '' });
const dashed = (x1: number, x2: number, y: number): Segment[] => {
  const out: Segment[] = [];
  for (let x = x1; x < x2 - 100; x += 150) out.push(seg(x, y, x + 100, y));
  out.push(seg(x2 - 100, y, x2, y));
  return out;
};
const PAGE = { width: 20000, height: 20000 };

function plan(): Segment[] {
  return [
    // outer walls: 0..6000 × 0..5000, faces 150 in
    seg(0, 0, 6000, 0), seg(6000, 0, 6000, 5000), seg(6000, 5000, 0, 5000), seg(0, 5000, 0, 0),
    seg(150, 150, 5850, 150), seg(5850, 150, 5850, 4850), seg(5850, 4850, 150, 4850), seg(150, 4850, 150, 150),
    // the wall between the two rooms, faces x 2950 / 3050, meeting the corridor wall in a T
    seg(2950, 150, 2950, 2500), seg(3050, 150, 3050, 2500),
    // corridor wall, faces y 2500 / 2600, doors 1800..2900 and 3100..4200
    seg(150, 2500, 1800, 2500), seg(4200, 2500, 5850, 2500), seg(150, 2600, 1800, 2600), seg(4200, 2600, 5850, 2600),
    seg(1800, 2500, 1800, 2600), seg(4200, 2500, 4200, 2600),
    // the pier: its jambs, its short faces
    seg(2900, 2500, 2900, 2600), seg(3100, 2500, 3100, 2600),
    seg(2900, 2500, 2950, 2500), seg(3050, 2500, 3100, 2500), seg(2900, 2600, 3100, 2600),
    // dash-dot thresholds on both faces, no swing
    ...dashed(1800, 2900, 2500), ...dashed(3100, 4200, 2500),
    ...dashed(1800, 2900, 2600), ...dashed(3100, 4200, 2600),
  ];
}

test('two doors with a pier between them: three rooms, not one', () => {
  const p = detectPlan(plan(), [], 1, PAGE);
  const areas = p.rooms.map((r) => r.areaMm2 / 1e6).sort((a, b) => b - a);
  const list = areas.map((a) => a.toFixed(2)).join(', ');
  // Corridor 5.7 × 2.25 m; the two rooms 2.8 × 2.35 m each.
  assert.equal(areas.length, 3, `rooms ${list}`);
  assert.ok(Math.abs(areas[0] - 12.83) < 0.4, `corridor: ${list}`);
  assert.ok(Math.abs(areas[1] - 6.58) < 0.3 && Math.abs(areas[2] - 6.58) < 0.3, `rooms: ${list}`);
});
