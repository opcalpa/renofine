/**
 * F701 (Cowork varv 7): the import's rooms never became rooms rows, so the Rum
 * list showed one empty "Badrum" beside a drawing of twelve rooms.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importedRoomsWithoutRow, matchRoomsByName } from '@/components/floormap/editor/sync/importedRoomRows';
import type { FloorMapShape } from '@/components/floormap/types';

const room = (id: string, name: string, extra: Partial<FloorMapShape> = {}, meta: Record<string, unknown> = {}): FloorMapShape =>
  ({ id, type: 'room', name, area: 6, planId: 'p1', coordinates: { points: [] }, metadata: { importId: 'imp', ...meta }, ...extra }) as unknown as FloorMapShape;

test('a named imported room without a row is picked; linked, unnamed, drawn by hand and tiny ones are not', () => {
  const shapes = [
    room('a', 'Badrum'),
    room('b', 'Korridor', { roomId: 'r1' }),
    room('c', 'Rum 10', {}, { importUnnamed: true }),
    room('d', 'Kök', {}, { importId: undefined }),
    room('e', 'Rum 7', { area: 0.4 }),
    room('f', 'Hall', { planId: 'p2' }),
  ];
  assert.deepEqual(importedRoomsWithoutRow(shapes, 'p1').map((s) => s.id), ['a']);
});

test('the project room of the same name is taken once; a second one with that name gets its own row', () => {
  const rooms = [room('a', 'badrum '), room('b', 'Sovrum'), room('c', 'Sovrum')];
  const unplaced = [{ id: 'r-bad', name: 'Badrum' }, { id: 'r-sov', name: 'Sovrum' }];
  const taken = matchRoomsByName(rooms, unplaced);
  assert.equal(taken.get('a'), 'r-bad');
  assert.equal(taken.get('b'), 'r-sov');
  assert.equal(taken.has('c'), false);
});
