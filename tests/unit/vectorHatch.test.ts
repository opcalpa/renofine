/**
 * PDF import, hatch removal: a flooring sheet's patterns (dots, herringbone,
 * tile grids, a layer that is all hatch) leave before the wall detection, and
 * the plan's own lines (walls, a dashed threshold, a door jamb) stay. Page
 * units, a 2000 × 1400 pt sheet; the patterns are drawn the way AutoCAD
 * exports them (a dot is a closed 14-gon 0.7 pt across).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeHatching } from '@/lib/vectorPlan/hatch';
import type { PageLines, Segment } from '@/lib/vectorPlan/segments';

const seg = (x1: number, y1: number, x2: number, y2: number, layer = ''): Segment => ({ x1, y1, x2, y2, layer });
const page = (segments: Segment[]): PageLines => ({ segments, arcs: [], width: 2000, height: 1400 });

function dot(cx: number, cy: number, layer = ''): Segment[] {
  const loop = { w: 0.7, h: 0.7 };
  return Array.from({ length: 14 }, (_, k) => {
    const a = (k / 14) * 2 * Math.PI, b = ((k + 1) / 14) * 2 * Math.PI;
    return { ...seg(cx + 0.35 * Math.cos(a), cy + 0.35 * Math.sin(a), cx + 0.35 * Math.cos(b), cy + 0.35 * Math.sin(b), layer), loop };
  });
}

/** A room's walls as two face lines 15 pt apart (300 mm at 1:20). */
function walls(x1: number, y1: number, x2: number, y2: number): Segment[] {
  const t = 15;
  return [
    seg(x1, y1, x2, y1), seg(x2, y1, x2, y2), seg(x2, y2, x1, y2), seg(x1, y2, x1, y1),
    seg(x1 - t, y1 - t, x2 + t, y1 - t), seg(x2 + t, y1 - t, x2 + t, y2 + t),
    seg(x2 + t, y2 + t, x1 - t, y2 + t), seg(x1 - t, y2 + t, x1 - t, y1 - t),
  ];
}

const kept = (lines: PageLines, out: Segment[]) => out.filter((s) => lines.segments.includes(s)).length;

test('a field of dots goes, the walls around it stay', () => {
  const plan = walls(100, 100, 700, 600);
  const dots: Segment[] = [];
  for (let x = 110; x < 690; x += 6) for (let y = 110; y < 590; y += 6) dots.push(...dot(x, y));
  const { lines, removed } = removeHatching(page([...plan, ...dots]));
  assert.equal(kept(lines, dots), 0);
  assert.equal(kept(lines, plan), plan.length);
  assert.equal(removed, dots.length);
});

test('herringbone goes, its clipped edge staves too, a door jamb across it stays', () => {
  const plan = walls(100, 100, 900, 700);
  const staves: Segment[] = [];
  for (let x = 110; x < 880; x += 18) {
    for (let y = 110; y < 680; y += 18) {
      staves.push(seg(x, y, x + 27.5, y + 27.5), seg(x + 9, y, x + 9 + 27.5, y - 27.5 + 9));
    }
  }
  // At the room's edge the stave is cut short.
  const edge = [seg(102, 640, 118, 656), seg(860, 102, 872, 114)];
  const jamb = seg(400, 100, 400, 112);
  const { lines } = removeHatching(page([...plan, ...staves, ...edge, jamb]));
  assert.equal(kept(lines, staves), 0);
  assert.equal(kept(lines, edge), 0);
  assert.ok(lines.segments.includes(jamb), 'the jamb runs across the pattern, not along it');
  assert.equal(kept(lines, plan), plan.length);
});

test('a tile grid of long lines goes, a wall pair and a window stay', () => {
  const grid: Segment[] = [];
  for (let i = 0; i <= 12; i++) {
    grid.push(seg(1200, 200 + i * 21, 1500, 200 + i * 21), seg(1200 + i * 25, 200, 1200 + i * 25, 452));
  }
  const pair = [seg(1100, 800, 1800, 800), seg(1100, 815, 1800, 815)];
  const window = [seg(1300, 900, 1500, 900), seg(1300, 905, 1500, 905), seg(1300, 910, 1500, 910)];
  const { lines } = removeHatching(page([...grid, ...pair, ...window]));
  assert.equal(kept(lines, grid), 0);
  assert.equal(kept(lines, pair), 2);
  assert.equal(kept(lines, window), 3);
});

test('a dashed threshold is as repetitive as a hatch but one cell wide, and stays', () => {
  const dashes: Segment[] = [];
  for (let x = 100; x < 1900; x += 7) dashes.push(seg(x, 1000, x + 3.5, 1000));
  const { lines } = removeHatching(page(dashes));
  assert.equal(kept(lines, dashes), dashes.length);
});

test('a layer that is all hatch takes its outlines with it; the wall layer stays', () => {
  const plan = walls(100, 100, 700, 600).map((s) => ({ ...s, layer: 'WALLS' }));
  const dots: Segment[] = [];
  for (let x = 110; x < 690; x += 6) for (let y = 110; y < 590; y += 6) dots.push(...dot(x, y, 'FLOOR'));
  const outline = [seg(105, 105, 695, 105, 'FLOOR'), seg(695, 105, 695, 595, 'FLOOR')];
  const { lines } = removeHatching(page([...plan, ...dots, ...outline]));
  assert.equal(kept(lines, outline), 0);
  assert.equal(kept(lines, plan), plan.length);
});

test('300 000 dot segments are taken out in well under the time a scale used to take', () => {
  const dots: Segment[] = [];
  for (let x = 50; x < 1950 && dots.length < 300_000; x += 3) for (let y = 50; y < 1350 && dots.length < 300_000; y += 3) dots.push(...dot(x, y));
  const t = performance.now();
  const { lines } = removeHatching(page(dots));
  assert.equal(lines.segments.length, 0);
  assert.ok(performance.now() - t < 3000, `took ${Math.round(performance.now() - t)} ms`);
});
