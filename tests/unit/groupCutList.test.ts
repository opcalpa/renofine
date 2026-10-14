/**
 * A site-built group's measure and cut list: the oak shelf of two sides,
 * three shelves and a divider reads as one 1 200 × 300 × 2 000 object and a
 * carpenter's list with identical boards counted.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { groupCutList } from '@/components/floormap/editor/objects/groupCutList';

const U = 0.1; // world units per mm

/** A board: centre (mm) in plan, size in mm, bottom above the floor, turned `rot` degrees. */
function board(id: string, cx: number, cy: number, w: number, d: number, h: number, bottom: number, rot = 0, material = 'oak'): FloorMapShape {
  return {
    id,
    type: 'freehand',
    coordinates: { points: [] },
    rotation: rot,
    groupId: 'g',
    metadata: {
      isUnifiedObject: true,
      unifiedObjectId: 'custom_box',
      placementX: cx * U,
      placementY: cy * U,
      customWidthMM: w,
      customDepthMM: d,
      elevationHeight: h,
      elevationBottom: bottom,
      material,
    },
  } as unknown as FloorMapShape;
}

function shelf(rot: number): FloorMapShape[] {
  // Built along x, then turned as a whole by `rot` about the origin.
  const parts: [string, number, number, number, number, number, number][] = [
    ['sideL', -589, 0, 22, 300, 2000, 0],
    ['sideR', 589, 0, 22, 300, 2000, 0],
    ['div', 0, 0, 22, 300, 1956, 22],
    ['s1', -295, 0, 567, 300, 22, 0],
    ['s2', -295, 0, 567, 300, 22, 1000],
    ['s3', 295, 0, 567, 300, 22, 0],
  ];
  const r = (rot * Math.PI) / 180;
  return parts.map(([id, x, y, w, d, h, b]) =>
    board(id, x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r), w, d, h, b, rot)
  );
}

test('the group reads as one measure and a cut list of counted boards', () => {
  const list = groupCutList(shelf(0))!;
  assert.deepEqual({ w: list.widthMM, d: list.depthMM, h: list.heightMM, b: list.bottomMM, n: list.boardCount }, { w: 1200, d: 300, h: 2000, b: 0, n: 6 });
  assert.deepEqual(
    list.boards.map((b) => [b.count, b.lengthMM, b.widthMM, b.thicknessMM, b.material]),
    [
      [2, 2000, 300, 22, 'oak'],
      [1, 1956, 300, 22, 'oak'],
      [3, 567, 300, 22, 'oak'],
    ]
  );
});

test('a group turned along a vertical wall keeps width along it and depth across', () => {
  const list = groupCutList(shelf(90))!;
  assert.equal(list.widthMM, 1200);
  assert.equal(list.depthMM, 300);
});
