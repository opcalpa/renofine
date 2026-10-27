/**
 * Beslut 27 okt: a glass wall never splits a room. The shower screen in the quality round's bathroom
 * made it two rooms (4,1 + 0,7 m²); the floor runs on under it and you see through. Glazing toward a
 * balcony still closes the room where nothing else does.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { getWallGraph } from '@/components/floormap/editor/geometry/wallGraph';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = (id: string, x1: number, y1: number, x2: number, y2: number, kind?: string) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K }, metadata: kind ? { wallKind: kind } : {} }) as unknown as FloorMapShape;
const box = (kindRight?: string) => [
  wall('top', 0, 0, 2000, 0),
  wall('right', 2000, 0, 2000, 2500, kindRight),
  wall('bottom', 2000, 2500, 0, 2500),
  wall('left', 0, 2500, 0, 0),
];
const faces = (shapes: FloorMapShape[]) => getWallGraph(shapes, 'p').faces;

test('a shower glass from wall to wall leaves the bathroom one room', () => {
  const shapes = [...box(), wall('glass', 1200, 0, 1200, 2500, 'glass')];
  assert.equal(faces(shapes).length, 1);
});

test('the same line drawn as an ordinary wall still parts the room in two', () => {
  const shapes = [...box(), wall('glass', 1200, 0, 1200, 2500)];
  assert.equal(faces(shapes).length, 2);
});

test('glazing that closes the room on the outside keeps the room', () => {
  assert.equal(faces(box('glass')).length, 1);
});
