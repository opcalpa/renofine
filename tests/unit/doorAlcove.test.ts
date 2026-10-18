/**
 * PDF import, a door set back in an alcove: the threshold is drawn in the
 * corridor wall, and the leaf swings down through the alcove into the
 * bathroom. The gap where the alcove meets the bathroom is the alcove's
 * mouth, not a second door: closing it sealed the alcove off and left the
 * bathroom with no way in (Jossi's rev A, 2026-10-19). Millimetres.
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

/** Leaf hinged at (hx, hy), 900 long, closed along +x, open along +y; arc as strokes. */
function swing(hx: number, hy: number, w: number): Segment[] {
  const out = [seg(hx, hy, hx, hy + w)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * (Math.PI / 2), b = ((i + 1) / 8) * (Math.PI / 2);
    out.push(seg(hx + Math.cos(a) * w, hy + Math.sin(a) * w, hx + Math.cos(b) * w, hy + Math.sin(b) * w));
  }
  return out;
}

function plan(): Segment[] {
  return [
    // outer walls: 0..4300 × 0..4000, faces 150 in
    seg(0, 0, 4300, 0), seg(4300, 0, 4300, 4000), seg(4300, 4000, 0, 4000), seg(0, 4000, 0, 0),
    seg(150, 150, 4150, 150), seg(4150, 150, 4150, 3850), seg(4150, 3850, 150, 3850), seg(150, 3850, 150, 150),
    // corridor wall, faces y 1150 / 1300, open 1500..2400 with a dashed threshold on both faces
    seg(150, 1150, 1500, 1150), seg(2400, 1150, 4150, 1150), seg(150, 1300, 1500, 1300), seg(2400, 1300, 4150, 1300),
    seg(1500, 1150, 1500, 1300), seg(2400, 1150, 2400, 1300),
    ...dashed(1500, 2400, 1150), ...dashed(1500, 2400, 1300),
    // the alcove's jambs down to the bathroom wall
    seg(1500, 1300, 1500, 1700), seg(2400, 1300, 2400, 1700),
    // bathroom wall, faces y 1700 / 1850, open over the alcove's mouth
    seg(150, 1700, 1500, 1700), seg(2400, 1700, 4150, 1700), seg(150, 1850, 1500, 1850), seg(2400, 1850, 4150, 1850),
    seg(1500, 1700, 1500, 1850), seg(2400, 1700, 2400, 1850),
    ...swing(1500, 1300, 900),
  ];
}

test('a door set back in an alcove: the bathroom gets the alcove and its way in', () => {
  const p = detectPlan(plan(), [], 1, PAGE);
  const areas = p.rooms.map((r) => r.areaMm2 / 1e6).sort((a, b) => b - a);
  // Bathroom 4.0 × 2.0 m plus the alcove 0.9 × 0.55 m; corridor 4.0 × 1.0 m.
  const bath = areas.find((a) => a > 7);
  assert.ok(bath !== undefined, `rooms ${areas.map((a) => a.toFixed(2)).join(', ')}`);
  assert.ok(Math.abs(bath - 8.5) < 0.25, `bathroom ${bath.toFixed(2)} m²`);
  assert.ok(areas.some((a) => Math.abs(a - 4) < 0.25), `corridor: rooms ${areas.map((a) => a.toFixed(2)).join(', ')}`);
});
