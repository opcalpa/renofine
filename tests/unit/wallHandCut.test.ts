/**
 * "Dela väggen här" (beslut verktyg-och-objektmeny § 2): onto a T near the click, else whole 50 mm; never through a
 * door; and two pieces cut by hand are never offered back as one by "Se över ritningen".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { handCutAt } from '@/components/floormap/editor/geometry/wallSplit';
import { planReview } from '@/components/floormap/editor/review/planReview';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, meta?: Record<string, unknown>) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, heightMM: 2400, metadata: meta, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const at = (x: number, y = 0) => ({ x: x * K, y: y * K });

const long = wall('long', 0, 0, 4000, 0);
const tee = wall('tee', 2500, 0, 2500, 2000);

test('a click near a cross wall cuts at the cross wall', () => {
  assert.deepEqual(handCutAt(long, [long, tee], 'p', at(2400, 20)), { t: 2500 / 4000, tee: true });
});

test('elsewhere the cut lands on whole 50 mm', () => {
  assert.deepEqual(handCutAt(long, [long, tee], 'p', at(1237)), { t: 1250 / 4000, tee: false });
});

test('never through a door, never a piece shorter than 150 mm', () => {
  const door = { id: 'd', type: 'opening', parentWallId: 'long', positionOnWall: 0.25, metadata: { widthMM: 900 } } as unknown as FloorMapShape;
  assert.deepEqual(handCutAt(long, [long, door], 'p', at(1100)), { blocked: 'opening' });
  assert.deepEqual(handCutAt(long, [long], 'p', at(60)), { blocked: 'end' });
});

test('two walls in line cut by hand are not offered back as one; one drawn in pieces still is', () => {
  const cut = [wall('a', 0, 0, 2000, 0, { cutByHand: true }), wall('b', 2000, 0, 4000, 0, { cutByHand: true })];
  assert.ok(!planReview(cut, 'p').some((f) => f.kind === 'inline'));
  const drawn = [wall('a', 0, 0, 2000, 0), wall('b', 2000, 0, 4000, 0)];
  assert.ok(planReview(drawn, 'p').some((f) => f.kind === 'inline'));
});
