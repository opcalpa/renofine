/**
 * A room the picture path grew from a name keeps that name, even when the
 * name's point lies outside what grew (Peab 89 as a picture: the dialog said
 * WC and SOVRUM, the plan got "Rum 6" and "Rum 9").
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nameRooms } from '@/lib/vectorPlan/labels';

const square = (x: number) => [{ x, y: 0 }, { x: x + 1000, y: 0 }, { x: x + 1000, y: 1000 }, { x, y: 1000 }];

test('a known name wins over label matching', () => {
  const names = nameRooms(
    [{ points: square(0), name: 'WC' }, { points: square(2000) }],
    [{ text: 'SOVRUM', x: 5000, y: 5000 }],
    1,
    (n) => `Rum ${n}`,
  );
  assert.deepEqual(names, ['WC', 'Rum 2']);
});

test('without a known name the label inside still names the room', () => {
  const names = nameRooms([{ points: square(0) }], [{ text: 'KÖK', x: 500, y: 500 }], 1, (n) => `Rum ${n}`);
  assert.deepEqual(names, ['KÖK']);
});
