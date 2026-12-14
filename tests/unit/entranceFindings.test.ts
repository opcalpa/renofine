/**
 * An imported home without a door to the outside is asked about in "Se över ritningen" (kort
 * review-entrance-door-2026-12-14: one import of Gotlandsgatan 71 lacked the door at the top of the kapprum).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { planReview } from '@/components/floormap/editor/review/planReview';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const P = (x: number, y: number) => ({ x: x * K, y: y * K });
const room = (id: string, x0: number, x1: number) =>
  ({ id, type: 'room', planId: 'p', name: id, coordinates: { points: [P(x0, 0), P(x1, 0), P(x1, 4000), P(x0, 4000)] } }) as unknown as FloorMapShape;
const wall = (id: string, a: [number, number], b: [number, number], source = 'vector-pdf') =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, coordinates: { x1: a[0] * K, y1: a[1] * K, x2: b[0] * K, y2: b[1] * K }, metadata: { source } }) as unknown as FloorMapShape;
const door = (id: string, wallId: string, kind: FloorMapShape['openingKind'] = 'door') =>
  ({ id, type: 'opening', planId: 'p', openingKind: kind, parentWallId: wallId, positionOnWall: 0.5, width: 900, coordinates: { points: [] }, metadata: {} }) as unknown as FloorMapShape;

// Three rooms in a row, 0–9 000 × 0–4 000: outer walls round them, two inner walls with doors between.
const home = (source = 'vector-pdf'): FloorMapShape[] => [
  room('Hall', 0, 3000), room('Kök', 3000, 6000), room('Rum', 6000, 9000),
  wall('top', [0, 0], [9000, 0], source), wall('bottom', [0, 4000], [9000, 4000], source),
  wall('left', [0, 0], [0, 4000], source), wall('right', [9000, 0], [9000, 4000], source),
  wall('i1', [3000, 0], [3000, 4000], source), wall('i2', [6000, 0], [6000, 4000], source),
  door('d1', 'i1'), door('d2', 'i2'),
];
const asked = (shapes: FloorMapShape[]) => planReview(shapes, 'p').filter((f) => f.kind === 'entrance');

test('an imported home with doors only between its rooms is asked where the front door is, and Visa shows the outer walls', () => {
  const [f] = asked(home());
  assert.ok(f, 'one question');
  assert.deepEqual([...f.shapeIds].sort(), ['bottom', 'left', 'right', 'top']);
  assert.equal(f.fix, undefined, 'nothing is drawn by itself');
});

test('a door in an outer wall is the front door: nothing is asked', () => {
  assert.equal(asked([...home(), door('front', 'left')]).length, 0);
});

test('a home drawn by hand, or a window in the outer wall, is not a front door question', () => {
  assert.equal(asked(home('drawn')).length, 0, 'drawn by hand: the owner is still drawing');
  assert.equal(asked([...home(), door('w', 'left', 'window')]).length, 1, 'a window is not a door');
});
