/**
 * Boards snap together (boards-snap-together-2026-11-30, Carl 30 nov: "skivor ... kan snappas mot varandra"): a shelf
 * let go between two gables fills the gap, and a board lifted beside another lines its top or underside up with it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alignedBottom, boardFitUpdates, spanBetween } from '@/components/floormap/editor/objects/boardSnap';
import type { ClearBox } from '@/components/floormap/editor/objects/objectClearance';
import { objectSize } from '@/components/floormap/editor/objects/objectSize';
import { objectPlacement } from '@/components/floormap/editor/objects/objectModel';
import { useFloorMapStore } from '@/components/floormap/store';
import type { FloorMapShape } from '@/components/floormap/types';

const box = (minX: number, maxX: number, bottom: number, top: number, minY = 0, maxY = 40): ClearBox => ({ minX, maxX, minY, maxY, bottom, top });

/** An object at (x, 0) in mm, plan units at 0.1 per mm. */
const object = (id: string, unifiedObjectId: string, x: number, w: number, d: number, h: number, bottom = 0): FloorMapShape =>
  ({
    id,
    type: 'freehand',
    planId: 'p',
    coordinates: { points: [{ x: (x - w / 2) / 10, y: -d / 20 }, { x: (x + w / 2) / 10, y: -d / 20 }, { x: (x + w / 2) / 10, y: d / 20 }, { x: (x - w / 2) / 10, y: d / 20 }] },
    metadata: { isUnifiedObject: true, unifiedObjectId, placementX: x / 10, placementY: 0, scale: 1, rotation: 0, customWidthMM: w, customDepthMM: d, elevationHeight: h, elevationBottom: bottom },
  }) as unknown as FloorMapShape;

test('a shelf between two gables: both ends near their inner faces, it spans the gap', () => {
  const gables = [box(0, 1.8, 0, 2000), box(81.8, 83.6, 0, 2000)];
  assert.deepEqual(spanBetween(box(3, 80, 400, 418), gables, 'x', 6), { lo: 1.8, hi: 81.8 });
  // Already fitting: nothing to do; one end far off: no fit.
  assert.equal(spanBetween(box(1.8, 81.8, 400, 418), gables, 'x', 6), null);
  assert.equal(spanBetween(box(20, 60, 400, 418), gables, 'x', 6), null);
  // A gable lower than the shelf does not hold it.
  assert.equal(spanBetween(box(3, 80, 400, 418), [box(0, 1.8, 0, 300), gables[1]], 'x', 6), null);
});

test('the shelf is cut to fit: width and centre between the gables, in mm', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);
  const left = object('l', 'custom_box', 9, 18, 400, 2000);
  const right = object('r', 'custom_box', 827, 18, 400, 2000);
  const shelf = object('s', 'custom_box', 420, 770, 380, 18, 400);
  const fit = boardFitUpdates(shelf, [left, right, shelf], 6);
  assert.ok(fit);
  const after = { ...shelf, ...fit, metadata: { ...shelf.metadata, ...fit!.metadata } } as FloorMapShape;
  assert.equal(Math.round(objectSize(after)!.width), 800);
  assert.equal(Math.round(objectPlacement(after).center.x * 10), 418);
  // A chair is no board.
  assert.equal(boardFitUpdates(object('c', 'furniture_armchair', 420, 770, 380, 800), [left, right], 6), null);
});

test('lifted beside a gable, the top lines up with its top, and the underside with its underside', () => {
  const gable = box(0, 1.8, 0, 2000);
  const shelf = box(2, 80, 0, 18);
  assert.equal(alignedBottom(1960, 18, shelf, [gable], 15, 60), 1982);
  assert.equal(alignedBottom(40, 18, shelf, [gable], 15, 60), 0);
  assert.equal(alignedBottom(900, 18, shelf, [gable], 15, 60), 900);
  // Far away on the plan: no pull.
  assert.equal(alignedBottom(1960, 18, box(40, 80, 0, 18), [gable], 15, 60), 1960);
});

import { flatOnWall, snapFreeObject } from '@/components/floormap/editor/objects/objectSnap';

test('a board beside a cupboard snaps against its side, never into it (Carl 1 dec)', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);
  // A cupboard 600 wide (x 0..600 mm); a board 18 thick standing on edge, its left face 10 mm into the cupboard.
  const cupboard = object('c', 'furniture_armchair', 300, 600, 600, 900);
  const board = object('b', 'custom_box', 599, 18, 600, 900);
  const { center } = snapFreeObject(board, { x: 59.9, y: 0 }, [cupboard, board], 'p', 6);
  const left = center.x * 10 - 9;
  assert.equal(Math.round(left), 600);
  // On a wall, a board is no socket: it meets what stands there.
  assert.equal(flatOnWall(board, { depth: 18 } as never), false);
});

import { shelfBetween } from '@/components/floormap/editor/objects/boardSnap';

test('"Hyllplan mellan": two gables 800 apart give a shelf 800 long, as deep and thick as they, halfway up', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);
  const left = object('l', 'custom_box', 9, 18, 400, 2000);
  const right = object('r', 'custom_box', 827, 18, 400, 2000);
  const s = shelfBetween(left, right)!;
  assert.deepEqual([s.lengthMM, s.depthMM, s.thicknessMM, s.bottomMM, s.rotation], [800, 400, 18, 991, 0]);
  assert.equal(Math.round(s.center.x * 10), 418);
  // Touching, or a chair: no shelf.
  assert.equal(shelfBetween(left, object('t', 'custom_box', 27, 18, 400, 2000)), null);
  assert.equal(shelfBetween(left, object('c', 'furniture_armchair', 827, 18, 400, 2000)), null);
  // A second click: the first shelf lies at 991, so the next goes halfway up the larger free gap, not on top of it (b-54).
  const first = object('s1', 'custom_box', 418, 800, 400, 18, 991);
  const next = shelfBetween(left, right, [left, right, first])!;
  assert.ok(Math.abs(next.bottomMM - 991) > 100, `a new height, got ${next.bottomMM}`);
  // Two gaps alike (0–991, 1 009–2 000): the lower one first.
  assert.equal(next.bottomMM, Math.round(991 / 2 - 9));
});

import { stackedCopyBottom } from '@/components/floormap/editor/objects/boardSnap';

test('a shelf tight between gables is copied up in the same compartment: halfway up, then the same spacing', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);
  const left = object('l', 'custom_box', 9, 18, 400, 900);
  const right = object('r', 'custom_box', 827, 18, 400, 900);
  const low = object('a', 'custom_box', 418, 800, 400, 18, 40);
  // Nothing above: halfway between its top (58) and the gable tops (900).
  assert.equal(stackedCopyBottom(low, [left, right, low]), 470);
  // A shelf at 340 over one at 40: the next goes up by the same 300.
  const mid = object('b', 'custom_box', 418, 800, 400, 18, 340);
  assert.equal(stackedCopyBottom(mid, [left, right, low, mid]), 640);
  // Not tight between gables: no stacking.
  assert.equal(stackedCopyBottom(object('c', 'custom_box', 418, 700, 400, 18, 40), [left, right]), null);
});

import { stackSpacing } from '@/components/floormap/editor/objects/stackSpacing';

test('"Fördela jämnt" on stacked shelves: ends stay, openings equal whatever the thickness; two in a compartment use its ends', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);
  const left = object('l', 'custom_box', 9, 18, 400, 1000);
  const right = object('r', 'custom_box', 827, 18, 400, 1000);
  const a = object('a', 'custom_box', 418, 800, 400, 20, 40);
  const b = object('b', 'custom_box', 418, 800, 400, 30, 200);
  const c = object('c', 'custom_box', 418, 800, 400, 20, 900);
  // 60 to 900 with 30 in between: two openings of 405.
  const s = stackSpacing([c, a, b], [left, right, a, b, c])!;
  assert.deepEqual([s.openings, s.gapMM, s.bottoms.get('b'), s.bottoms.has('a'), s.bottoms.has('c')], [2, 405, 465, false, false]);
  // Two shelves alone in a 0–1000 compartment: three openings of 320.
  const two = stackSpacing([a, c], [left, right, a, c])!;
  assert.deepEqual([two.openings, two.gapMM, two.bottoms.get('a'), two.bottoms.get('c')], [3, 320, 320, 660]);
  // Side by side, not stacked: not this rule.
  assert.equal(stackSpacing([left, right], [left, right]), null);
});

import { commonStackGap, stackAtGap } from '@/components/floormap/editor/objects/stackSpacing';

test('"Fördela jämnt" with a typed gap: the first selected stays, the rest stack from it up and down', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);
  const a = object('a', 'custom_box', 418, 800, 400, 20, 100);
  const b = object('b', 'custom_box', 418, 800, 400, 20, 400);
  const c = object('c', 'custom_box', 418, 800, 400, 20, 700);
  const d = object('d', 'custom_box', 418, 800, 400, 20, 935);
  // Anchor d (top) stays at 935; 235 free under each: c 680, b 425, a 170.
  const down = stackAtGap([d, c, b, a], 235, 'd')!;
  assert.deepEqual([down.get('c'), down.get('b'), down.get('a'), down.has('d')], [680, 425, 170, false]);
  // Anchor a (bottom) stays at 100: b 355, c 610, d 865.
  const up = stackAtGap([a, b, c, d], 235, 'a')!;
  assert.deepEqual([up.get('b'), up.get('c'), up.get('d'), up.has('a')], [355, 610, 865, false]);
  // Too big a gap below the anchor would put one under the floor.
  assert.equal(stackAtGap([d, c, b, a], 400, 'd'), null);
  // The common gap is shown only when every opening is the same.
  assert.equal(commonStackGap([a, b, c]), 280);
  assert.equal(commonStackGap([a, b, c, d]), null);
});

import { bottomForGap, verticalGaps } from '@/components/floormap/editor/objects/objectGaps';

test('Avstånd over and under: face to face, from the top up and the underside down; a typed gap moves it', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);
  const low = object('a', 'custom_box', 418, 800, 400, 20, 100);
  const mid = object('b', 'custom_box', 418, 800, 400, 20, 313);
  const top = object('c', 'custom_box', 418, 800, 400, 20, 700);
  const all = [low, mid, top];
  // Under: 313 − (100 + 20) = 193; over: 700 − 333 = 367.
  assert.deepEqual(verticalGaps(mid, all), { below: 193, above: 367 });
  assert.deepEqual(verticalGaps(low, all), { below: 100, above: 193 });
  assert.equal(verticalGaps(top, all)!.above, null);
  // 300 under puts its underside at 420; 300 over puts its top at 400.
  assert.equal(bottomForGap(mid, 'below', 300, all), 420);
  assert.equal(bottomForGap(mid, 'above', 300, all), 380);
  // Never through the shelf above.
  assert.equal(bottomForGap(mid, 'below', 900, all), 680);
});
