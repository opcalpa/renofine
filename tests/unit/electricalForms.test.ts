/** An outlet and a switch drawn as what they are on a wall (Carl 10 dec): a plate, the outlet's cups, the switch's button. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { electricalParts } from '@/components/floormap/3d/utils/electricalForms';

test('a double outlet is a plate with two cups, each with two pin holes', () => {
  const parts = electricalParts({ symbol: 'outlet', outlets: 2 }, 150, 45, 80)!;
  assert.equal(parts.filter((p) => p.t === 'block').length, 1);
  assert.equal(parts.filter((p) => p.t === 'tube' && p.surface === 'dark').length, 4);
});

test('a switch is a plate with a round button toward the room', () => {
  const parts = electricalParts({ symbol: 'switch' }, 80, 45, 80)!;
  const button = parts.find((p) => p.t === 'tube' && p.surface === 'body');
  assert.ok(button && button.t === 'tube' && button.to[2] > button.from[2]);
});

test('other electrical things stay boxes', () => {
  assert.equal(electricalParts({ symbol: 'light' } as never, 100, 100, 100), null);
  assert.equal(electricalParts(undefined, 100, 100, 100), null);
});
