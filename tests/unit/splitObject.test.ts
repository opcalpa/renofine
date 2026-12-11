/**
 * "Dela" on a board, a rod, a bench (Carl 11 dec): two pieces where there was one, cut across its length; together
 * they cover exactly what the one did. Never on a chair or a cabinet.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canSplitObject, splitAtFromPoint, splitObjectAt } from '@/components/floormap/editor/objects/splitObject';
import { useFloorMapStore } from '@/components/floormap/store';
import type { FloorMapShape } from '@/components/floormap/types';

const setup = () => useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);

// A loose board 1 200 long, free in the room, centred at (1 000, 500) mm, turned `rot` degrees.
const board = (rot = 0, extra: Record<string, unknown> = {}): FloorMapShape =>
  ({
    id: 'b',
    type: 'freehand',
    planId: 'p',
    rotation: rot,
    coordinates: { points: [{ x: 100, y: 50 }, { x: 101, y: 51 }] },
    metadata: { isUnifiedObject: true, unifiedObjectId: 'custom_box', placementX: 100, placementY: 50, customWidthMM: 1200, customDepthMM: 300, elevationHeight: 19, ...extra },
  }) as unknown as FloorMapShape;

const centerOf = (s: Partial<FloorMapShape>) => ({ x: s.metadata!.placementX as number, y: s.metadata!.placementY as number });
const close = (a: number, b: number) => Math.abs(a - b) < 1e-6;

test('a board, a rod and a bench can be cut; a cabinet and a chair cannot', () => {
  setup();
  assert.equal(canSplitObject(board()), true);
  for (const id of ['base_cabinet', 'furniture_chair']) {
    assert.equal(canSplitObject({ ...board(), metadata: { ...board().metadata, unifiedObjectId: id } } as FloorMapShape), false, id);
  }
});

test('cut 400 from the left: the board is the left 400, a new piece the right 800, end to end where it lay', () => {
  setup();
  const cut = splitObjectAt(board(), [], 400)!;
  assert.equal(cut.keep.metadata!.customWidthMM, 400);
  assert.equal(cut.piece.metadata!.customWidthMM, 800);
  // Left end at x = 1 000 − 600 = 400 mm → 40 units; the left piece's centre at 600 mm, the right piece's at 1 200.
  assert.ok(close(centerOf(cut.keep).x, 60) && close(centerOf(cut.keep).y, 50), JSON.stringify(centerOf(cut.keep)));
  assert.ok(close(centerOf(cut.piece).x, 120) && close(centerOf(cut.piece).y, 50), JSON.stringify(centerOf(cut.piece)));
  // The rest of what it is comes along: depth, thickness, material.
  assert.equal(cut.piece.metadata!.customDepthMM, 300);
  assert.equal(cut.piece.metadata!.elevationHeight, 19);
});

test('turned 90°: the cut runs across its length, down the plan', () => {
  setup();
  const cut = splitObjectAt(board(90), [], 400)!;
  assert.ok(close(centerOf(cut.keep).x, 100) && close(centerOf(cut.keep).y, 10), JSON.stringify(centerOf(cut.keep)));
  assert.ok(close(centerOf(cut.piece).x, 100) && close(centerOf(cut.piece).y, 70), JSON.stringify(centerOf(cut.piece)));
});

test('a click on the plan lands on a whole centimetre, and never leaves a piece under 50 mm', () => {
  setup();
  assert.equal(splitAtFromPoint(board(), { x: 110.04, y: 50 }), 700);
  assert.equal(splitAtFromPoint(board(), null), 600);
  assert.equal(splitAtFromPoint(board(), { x: 40, y: 50 }), 50);
  assert.equal(splitObjectAt(board(), [], 20), null);
});

test('on a wall: each piece keeps its back to the wall, and the two cover the run it did', () => {
  setup();
  const wall = { id: 'w', type: 'wall', planId: 'p', coordinates: { x1: 0, y1: 0, x2: 400, y2: 0 }, thicknessMM: 100 } as unknown as FloorMapShape;
  const onWall = {
    ...board(),
    wallRelative: { wallId: 'w', distanceFromWallStart: 1000, width: 1200, depth: 300, perpendicularOffset: 50, elevationBottom: 900, height: 19 },
  } as FloorMapShape;
  const cut = splitObjectAt(onWall, [wall, onWall], 400)!;
  assert.deepEqual([cut.keep.wallRelative!.distanceFromWallStart, cut.keep.wallRelative!.width], [1000, 400]);
  assert.deepEqual([cut.piece.wallRelative!.distanceFromWallStart, cut.piece.wallRelative!.width], [1400, 800]);
  assert.equal(cut.piece.wallRelative!.perpendicularOffset, 50);
  assert.equal(cut.piece.wallRelative!.elevationBottom, 900);
});
