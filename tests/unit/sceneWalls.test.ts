/**
 * planner-line-shapes-become-3d-walls: a stroke drawn with the shape tool is a
 * sketch, not a 2.7 m wall in 3D. The legacy editor's `line` with a thickness
 * is still a wall.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { standsAsWall3D } from '@/components/floormap/3d/utils/sceneWalls';
import { SKETCH_STROKE } from '@/components/floormap/utils/sketchLine';
import type { FloorMapShape } from '@/components/floormap/types';

const line = (extra: Partial<FloorMapShape>): FloorMapShape =>
  ({ id: 'l', type: 'line', coordinates: { x1: 0, y1: 0, x2: 300, y2: 0 }, ...extra }) as FloorMapShape;

test('a new sketch line (metadata.sketch) stands nowhere in 3D', () => {
  assert.equal(standsAsWall3D(line({ strokeColor: SKETCH_STROKE, metadata: { sketch: true } })), false);
});

test('a sketch line drawn before the marker existed is recognised by its stroke', () => {
  assert.equal(standsAsWall3D(line({ strokeColor: SKETCH_STROKE })), false);
});

test('a legacy line with a thickness is still a wall', () => {
  assert.equal(standsAsWall3D(line({ thicknessMM: 150, strokeColor: '#000000' })), true);
});

test('a wall stands; a room boundary does not', () => {
  const wall = { ...line({}), type: 'wall' } as FloorMapShape;
  assert.equal(standsAsWall3D(wall), true);
  assert.equal(standsAsWall3D({ ...wall, metadata: { wallKind: 'boundary' } }), false);
});

test('a room is no wall', () => {
  assert.equal(standsAsWall3D({ id: 'r', type: 'room', coordinates: { points: [] } } as unknown as FloorMapShape), false);
});
