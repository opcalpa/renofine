/**
 * The legend's two areas (golvyta, boarea) leave balconies out. A balcony is
 * drawn as a room so it can be measured, but an ad or a contract never counts
 * it as living space, so it gets its own line instead.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planAreas } from '@/components/floormap/utils/planAreas';
import { roomTypeOf } from '@/components/floormap/utils/roomType';
import type { FloorMapShape } from '@/components/floormap/types';

// Each room in a spot of its own: rooms on top of each other count their shared floor once (roomOverlaps).
let spot = 0;
const room = (name: string, area: number, metadata: Record<string, unknown> = {}): FloorMapShape => {
  const x = 200 * spot++;
  return {
    id: name,
    type: 'room',
    name,
    area,
    coordinates: { points: [{ x, y: 0 }, { x: x + 100, y: 0 }, { x: x + 100, y: 100 }, { x, y: 100 }] },
    metadata,
  };
};

test('a balcony from the import (flagged) and one drawn by hand (named) are both outdoors', () => {
  const isOutdoor = (r: FloorMapShape) => roomTypeOf(r).type === 'balcony';
  assert.equal(isOutdoor(room('Rum 4', 5, { outdoor: true })), true);
  assert.equal(isOutdoor(room('Rum 4', 5, { roomType: 'balcony' })), true);
  assert.equal(isOutdoor(room('Balkong 2', 5)), true);
  assert.equal(isOutdoor(room('Uteplats', 5)), true);
  assert.equal(isOutdoor(room('Sovrum', 5)), false);
});

test('floor area and living area leave balconies out; they get their own sum', () => {
  const areas = planAreas([room('Kök', 20), room('Sovrum', 12), room('Balkong', 2.9), room('Rum 5', 2.9, { outdoor: true })], null);
  assert.equal(areas.floorM2, 32);
  assert.equal(areas.boaM2, 32);
  assert.equal(areas.rooms, 2);
  assert.equal(areas.outdoorRooms, 2);
  assert.equal(areas.outdoorM2, 5.8);
});

test('a storeroom with no wall shared with the home is biarea: in the floor area, not in the boarea', () => {
  const areas = planAreas([room('Kök', 20), room('Förråd', 3)], null);
  assert.equal(areas.floorM2, 23);
  assert.equal(areas.biaM2, 3);
  assert.equal(areas.biaRooms, 1);
  assert.equal(areas.boaM2, 20);
});

test('a chosen type wins over the name', () => {
  const areas = planAreas([room('Kök', 20), room('Balkong', 4, { roomType: 'living' })], null);
  assert.equal(areas.outdoorRooms, 0);
  assert.equal(areas.floorM2, 24);
});

test('a garage, a boiler room and an attic are biarea by their name; a vindsrum is lived in (blind review 19 okt)', () => {
  const a = planAreas([room('Sovrum', 12), room('Garage', 22), room('Pannrum', 6), room('Kattvind', 4), room('Vindsrum', 10)], null);
  assert.equal(a.biaM2, 32);
  assert.equal(a.boaM2, 22);
});

test('rooms from an import beside rooms drawn by hand: the legend can say each drawing\'s own floor', () => {
  const areas = planAreas([
    room('Kök', 20),
    room('Hall', 9.8),
    room('Sovrum', 30, { importId: 'imp-1', importName: 'Killinge Entreplan.png' }),
    room('Bad', 15, { importId: 'imp-1' }),
  ], null);
  assert.equal(areas.floorM2, 74.8);
  assert.deepEqual(areas.floorBySource, [
    { importId: null, name: null, floorM2: 29.8 },
    { importId: 'imp-1', name: 'Killinge Entreplan.png', floorM2: 45 },
  ]);
  assert.deepEqual(planAreas([room('Kök', 20), room('Hall', 9.8)], null).floorBySource, []);
});
