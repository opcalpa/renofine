/**
 * The legend's two areas (golvyta, boarea) leave balconies out. A balcony is
 * drawn as a room so it can be measured, but an ad or a contract never counts
 * it as living space, so it gets its own line instead.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planAreas } from '@/components/floormap/utils/planAreas';
import { isOutdoorRoom } from '@/components/floormap/utils/outdoorRoom';
import type { FloorMapShape } from '@/components/floormap/types';

const room = (name: string, area: number, metadata: Record<string, unknown> = {}): FloorMapShape => ({
  id: name,
  type: 'room',
  name,
  area,
  coordinates: { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }] },
  metadata,
});

test('a balcony from the import (flagged) and one drawn by hand (named) are both outdoors', () => {
  assert.equal(isOutdoorRoom(room('Rum 4', 5, { outdoor: true })), true);
  assert.equal(isOutdoorRoom(room('Balkong 2', 5)), true);
  assert.equal(isOutdoorRoom(room('Uteplats', 5)), true);
  assert.equal(isOutdoorRoom(room('Sovrum', 5)), false);
});

test('floor area and living area leave balconies out; they get their own sum', () => {
  const areas = planAreas([room('Kök', 20), room('Sovrum', 12), room('Balkong', 2.9), room('Rum 5', 2.9, { outdoor: true })], null);
  assert.equal(areas.floorM2, 32);
  assert.equal(areas.boaM2, 32);
  assert.equal(areas.rooms, 2);
  assert.equal(areas.outdoorRooms, 2);
  assert.equal(areas.outdoorM2, 5.8);
});
