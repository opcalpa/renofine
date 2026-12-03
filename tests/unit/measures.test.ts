/**
 * Ett mått som syns går att dra och skriva (dom 3 dec § 2.1): every measure a kind of thing shows has a writer that
 * exists and a 3D grip that is there. Red here means a figure on screen that only goes one way.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { commands } from '@/components/floormap/editor/core/commands';
import * as objectSize from '@/components/floormap/editor/objects/objectSize';
import * as openingResize from '@/components/floormap/editor/geometry/openingResize';
import { MEASURE_KINDS, measuresOf } from '@/components/floormap/editor/objects/measures';

const shared: Record<string, unknown> = { ...objectSize, ...openingResize };

for (const kind of MEASURE_KINDS) {
  test(`${kind}: every measure is written and dragged`, () => {
    const list = measuresOf(kind);
    assert.ok(list.length > 0);
    for (const m of list) {
      const writer = (commands as Record<string, unknown>)[m.write] ?? shared[m.write];
      assert.equal(typeof writer, 'function', `${kind}.${m.key}: no writer ${m.write}`);
      assert.ok(existsSync(`src/components/floormap/3d/scene/${m.grip}.tsx`), `${kind}.${m.key}: no grip ${m.grip}`);
    }
  });
}

test('a worktop: Bredd to the free end, Djup to the front, never under the cabinets', async () => {
  const { worktopWidthTo, worktopDepthTo, worktopFreeEnds } = await import('@/components/floormap/elevation/worktopMeasures');
  // A run of 1 800 along a wall, its left end against the side wall at x = 0, nothing on the right.
  const piece = { centerX: 950, centerY: 330, length: 1800, depth: 620, bottom: 870, rotationDeg: 0, ids: ['a', 'b', 'c'], spec: {} };
  const walls = [{ x1: 0, y1: 0, x2: 0, y2: 3000, thicknessMM: 100 }];
  const free = worktopFreeEnds({ ...piece, centerX: 950 }, walls, []);
  assert.deepEqual(free, { left: false, right: true });
  assert.deepEqual(worktopWidthTo(piece, 2000, free), { patch: { overhangRightMM: 200 }, side: 'right', outMM: 200 });
  assert.deepEqual(worktopWidthTo(piece, 1700, free), { minMM: 1800 });
  assert.deepEqual(worktopWidthTo(piece, 2000, { left: false, right: false }), { blocked: true });
  // A tall cabinet on the right blocks that end: the width goes left.
  const tall = [{ id: 't', centerX: 2750, centerY: 300, width: 600, depth: 600, rotationDeg: 0, top: 2100 }];
  assert.deepEqual(worktopFreeEnds({ ...piece, centerX: 1550 }, [], tall), { left: true, right: false });
  assert.deepEqual(worktopDepthTo(piece, 700), { patch: { overhangFrontMM: 100 }, frontMM: 100 });
  assert.deepEqual(worktopDepthTo(piece, 500), { minMM: 600 });
});
