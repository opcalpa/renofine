/**
 * Våg 4's 3D findings: the view turned about a spot of empty ground far from the model, "Gå runt"
 * always began in the living room, and a cut-down wall split a rounded bend in a tall half and a
 * stub. Pure parts of the fixes: the pivot, the walk room and the bend partners.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orbitPivot } from '@/components/floormap/3d/utils/orbitPivot';
import { walkRoomOf } from '@/components/floormap/3d/utils/sceneModel';
import { withBendPartners } from '@/components/floormap/3d/utils/cutaway';
import type { FloorMapShape } from '@/components/floormap/types';

const camera = { x: 0, y: 8000, z: 12000 };
const bounds = { minX: -3000, maxX: 3000, minZ: -2000, maxZ: 2000 };

test('a press on the model turns about that point', () => {
  const hit = { x: 1000, y: 900, z: 500 };
  assert.deepEqual(orbitPivot(camera, hit, { x: 1200, y: 0, z: 800 }, bounds), hit);
});

test('a press on the model\'s floor turns about that spot of floor', () => {
  const floor = { x: -2000, y: 0, z: 1000 };
  assert.deepEqual(orbitPivot(camera, null, floor, bounds), floor);
});

test('a press on the empty ground beside the model turns about the model\'s middle', () => {
  assert.deepEqual(orbitPivot(camera, null, { x: 15000, y: 0, z: -9000 }, bounds), { x: 0, y: 0, z: 0 });
});

test('a press on the sky turns about the model\'s middle too', () => {
  assert.deepEqual(orbitPivot(camera, null, null, bounds), { x: 0, y: 0, z: 0 });
});

test('a wall right in front of the camera is too close to turn about', () => {
  const near = { x: 0, y: 7900, z: 11800 };
  assert.deepEqual(orbitPivot(camera, near, null, bounds), { x: 0, y: 0, z: 0 });
});

const room = (id: string, x0: number, y0: number, x1: number, y1: number) =>
  ({ id, type: 'room', coordinates: { points: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] } }) as unknown as FloorMapShape;
const rooms = [room('kok', 0, 0, 4000, 2000), room('vardagsrum', 0, 3000, 5000, 7000)];

test('Gå runt starts in the selected room', () => {
  assert.equal(walkRoomOf(['vardagsrum'], rooms, [])?.id, 'vardagsrum');
});

test('Gå runt starts in the room the selected object stands in', () => {
  assert.equal(walkRoomOf(['skap'], rooms, [{ id: 'skap', x: 3000, y: 300 }])?.id, 'kok');
});

test('with nothing selected Gå runt starts in the first room, not the biggest', () => {
  assert.equal(walkRoomOf([], rooms, [])?.id, 'kok');
});

test('a cut-down wall takes the other half of its rounded corner with it', () => {
  const corners = [{ ends: [{ wallId: 'a' }, { wallId: 'b' }] }, { ends: [{ wallId: 'c' }, { wallId: 'd' }] }];
  assert.deepEqual([...withBendPartners(new Set(['a']), corners)].sort(), ['a', 'b']);
  const none = new Set<string>();
  assert.equal(withBendPartners(none, corners), none);
});

test('a chain of rounded corners folds down together', () => {
  const corners = [{ ends: [{ wallId: 'a' }, { wallId: 'b' }] }, { ends: [{ wallId: 'b' }, { wallId: 'c' }] }];
  assert.deepEqual([...withBendPartners(new Set(['c']), corners)].sort(), ['a', 'b', 'c']);
});
