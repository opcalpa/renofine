/**
 * F701 (Cowork varv 7): the import's rooms never became rooms rows, so the Rum
 * list showed one empty "Badrum" beside a drawing of twelve rooms. F801 (varv 8):
 * still three short, the WC under 1 m², a room Rätta closed, one still asked about.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomsWithoutRow, matchRoomsByName } from '@/components/floormap/editor/sync/importedRoomRows';
import type { FloorMapShape } from '@/components/floormap/types';

const room = (id: string, name: string, extra: Partial<FloorMapShape> = {}, meta: Record<string, unknown> = {}): FloorMapShape =>
  ({ id, type: 'room', name, area: 6, planId: 'p1', coordinates: { points: [] }, metadata: { importId: 'imp', ...meta }, ...extra }) as unknown as FloorMapShape;

test('every room on the plan without a row is picked; linked, still to be asked, other plans and slivers are not (F801)', () => {
  const shapes = [
    room('a', 'Badrum'),
    room('b', 'Korridor', { roomId: 'r1' }),
    room('c', 'Rum 10', {}, { importUnnamed: true }),
    room('d', 'Rum 1', {}, { importId: undefined }),
    room('e', 'Hall 2', { area: 0.86 }),
    room('f', 'Hall', { planId: 'p2' }),
    room('g', 'Rum 3', {}, { needsNaming: true }),
    room('h', 'Rum 7', { area: 0.2 }),
  ];
  assert.deepEqual(roomsWithoutRow(shapes, 'p1').map((s) => s.id), ['a', 'c', 'd', 'e']);
});

test('the project room of the same name is taken once; a second one with that name gets its own row', () => {
  const rooms = [room('a', 'badrum '), room('b', 'Sovrum'), room('c', 'Sovrum')];
  const unplaced = [{ id: 'r-bad', name: 'Badrum' }, { id: 'r-sov', name: 'Sovrum' }];
  const taken = matchRoomsByName(rooms, unplaced);
  assert.equal(taken.get('a'), 'r-bad');
  assert.equal(taken.get('b'), 'r-sov');
  assert.equal(taken.has('c'), false);
});
