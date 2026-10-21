/**
 * "Markera likadana": one base cabinet takes every base cabinet in its room,
 * or on the plan; a door takes the doors, never the windows.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { similarShapeIds, hasSimilar } from '@/components/floormap/editor/core/selectSimilar';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const box = (x0: number, x1: number) => ({
  points: [{ x: x0 * K, y: 0 }, { x: x1 * K, y: 0 }, { x: x1 * K, y: 3000 * K }, { x: x0 * K, y: 3000 * K }],
});
const room = (id: string, x0: number, x1: number) => ({ id, type: 'room', planId: 'p', coordinates: box(x0, x1) }) as unknown as FloorMapShape;
const obj = (id: string, type: string, x: number, extra: Partial<FloorMapShape> = {}) =>
  ({
    id, type: 'freehand', planId: 'p',
    coordinates: { points: [{ x: x * K, y: 1500 * K }] },
    metadata: { isUnifiedObject: true, unifiedObjectId: type, placementX: x * K, placementY: 1500 * K },
    ...extra,
  }) as unknown as FloorMapShape;
const wall = { id: 'w', type: 'wall', planId: 'p', thicknessMM: 120, coordinates: { x1: 0, y1: 0, x2: 600, y2: 0 } } as unknown as FloorMapShape;
const opening = (id: string, kind: 'door' | 'window') =>
  ({ id, type: 'opening', planId: 'p', parentWallId: 'w', openingKind: kind }) as unknown as FloorMapShape;

const shapes = [
  room('kok', 0, 4000), room('bad', 4000, 6000), wall,
  obj('a', 'base_cabinet', 500), obj('b', 'base_cabinet', 1200), obj('c', 'base_cabinet', 5000),
  obj('d', 'dishwasher', 1800), obj('h', 'base_cabinet', 2200, { hidden: true }),
  opening('d1', 'door'), opening('d2', 'door'), opening('f1', 'window'),
];

test('in the room: the base cabinets of that room only', () => {
  assert.deepEqual(similarShapeIds(shapes[3], shapes, 'p', 'room').sort(), ['a', 'b']);
});

test('on the plan: every base cabinet, never a hidden one or a dishwasher', () => {
  assert.deepEqual(similarShapeIds(shapes[3], shapes, 'p', 'plan').sort(), ['a', 'b', 'c']);
});

test('a door takes the doors, not the window', () => {
  assert.deepEqual(similarShapeIds(opening('d1', 'door'), shapes, 'p', 'plan').sort(), ['d1', 'd2']);
});

test('the menu offers it only when there is more than one', () => {
  assert.equal(hasSimilar(shapes[6], shapes, 'p'), false);
  assert.equal(hasSimilar(shapes[3], shapes, 'p'), true);
});
