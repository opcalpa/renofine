/**
 * An object is in the room it stands in (granskning beslut 4, TWIN-01): moving it re-derives its
 * room in the same undo step; an outlet on the wall's inside face still belongs to the room; far
 * outside every room it belongs to none; a room linked from a list with nothing drawn is left alone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import { buildObjectRoomPatches } from '@/components/floormap/editor/geometry/objectRooms';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
const box = (x0: number, y0: number, x1: number, y1: number) => ({
  points: [{ x: x0 * K, y: y0 * K }, { x: x1 * K, y: y0 * K }, { x: x1 * K, y: y1 * K }, { x: x0 * K, y: y1 * K }],
});
const room = (id: string, roomId: string | undefined, x0: number, x1: number) =>
  ({ id, type: 'room', planId: 'p', roomId, name: id, metadata: {}, coordinates: box(x0, 0, x1, 3000) }) as unknown as FloorMapShape;
const object = (id: string, x: number, y: number, roomId?: string) =>
  ({
    id, type: 'freehand', planId: 'p', roomId,
    coordinates: { points: [{ x: x * K, y: y * K }, { x: x * K + 1, y: y * K + 1 }] },
    metadata: { isUnifiedObject: true, unifiedObjectId: 'outlet_double', placementX: x * K, placementY: y * K },
  }) as unknown as FloorMapShape;

// Kök 0–4000, Bad 4000–6000 (mm).
const setup = (objects: FloorMapShape[]) => {
  useFloorMapStore.setState({
    currentPlanId: 'p',
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K },
    shapes: [room('kok', 'room-kok', 0, 4000), room('bad', 'room-bad', 4000, 6000), ...objects],
  });
  resetHistory();
};
const roomIdOf = (id: string) => getShapes().find((s) => s.id === id)?.roomId;

test('an object dragged from the kitchen to the bathroom is in the bathroom, and Cmd+Z puts both back', () => {
  setup([object('uttag', 2000, 1500, 'room-kok')]);
  execute('shape.move', { ids: ['uttag'], dx: 3000 * K, dy: 0 });
  assert.equal(roomIdOf('uttag'), 'room-bad');
  undo();
  assert.equal(roomIdOf('uttag'), 'room-kok');
});

test('dragged 8 m out of every room, it is in no room', () => {
  setup([object('uttag', 2000, 1500, 'room-kok')]);
  execute('shape.move', { ids: ['uttag'], dx: 0, dy: 8000 * K });
  assert.equal(roomIdOf('uttag'), undefined);
});

test('an outlet just past the inside face of the wall still belongs to the room', () => {
  setup([object('uttag', 2000, -120)]);
  const patches = buildObjectRoomPatches(getShapes());
  assert.deepEqual(patches.map((p) => p.op === 'update' && p.after.roomId), ['room-kok']);
});

test('an object linked from a room list, with that room not drawn on the plan, is left alone', () => {
  setup([object('blandare', 2000, 1500, 'room-elsewhere')]);
  assert.equal(buildObjectRoomPatches(getShapes()).length, 0);
});

test('a room drawn under an object takes it in when the room changes', () => {
  setup([object('lampa', 7000, 1500)]);
  assert.equal(roomIdOf('lampa'), undefined);
  execute('shape.update', { id: 'bad', updates: { coordinates: box(4000, 0, 8000, 3000) } });
  assert.equal(roomIdOf('lampa'), 'room-bad');
});
