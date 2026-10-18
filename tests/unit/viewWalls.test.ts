/**
 * Elevation sheet → plan walls: a sheet's views are one room's walls. The room
 * whose walls explain all the widths together wins over a big room that has a
 * wall of every length; inside it each view takes its own wall, and opposite
 * walls of equal length are both used before any is shared.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignViews } from '@/lib/vectorPlan/viewWalls';

const page = (roomKey: string, name: string, lengthMm: number) => ({ roomKey, name, lengthMm });
const kitchen = [920, 1460, 1580, 2740, 3200, 3440, 5360, 5360, 530, 500, 2260, 3226].map((l, i) => page('kök', `k${i}`, l));
const wc = [page('wc', 'n', 840), page('wc', 'e', 1101), page('wc', 's', 800), page('wc', 'w', 1120)];

test("a WC sheet lands in the WC, not on the kitchen's walls of similar length", () => {
  const fits = assignViews([890, 890, 1215, 1330], [...kitchen, ...wc]);
  assert.deepEqual(fits.map((f) => f?.page.roomKey), ['wc', 'wc', 'wc', 'wc']);
  assert.deepEqual(new Set(fits.map((f) => f?.page.name)), new Set(['n', 's', 'w', 'e']), 'each view its own wall');
});

test('a kitchen sheet with one long wall still finds the kitchen', () => {
  const fits = assignViews([5362], [...kitchen, ...wc]);
  assert.equal(fits[0]?.page.roomKey, 'kök');
  assert.equal(fits[0]?.page.lengthMm, 5360);
});

test('a revised view drawn beside the original shares its wall only when no wall is free', () => {
  const room = [page('r', 'a', 1450), page('r', 'b', 2770)];
  const fits = assignViews([1450, 2770, 1450], room);
  assert.equal(fits[0]?.page.name, 'a');
  assert.equal(fits[1]?.page.name, 'b');
  assert.equal(fits[2]?.page.name, 'a');
});

test('no walls, no fits', () => {
  assert.deepEqual(assignViews([900], []), [null]);
});
