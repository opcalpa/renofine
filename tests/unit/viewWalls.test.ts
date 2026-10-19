/**
 * Elevation sheet → plan walls: a sheet's views are one room's walls. The room
 * whose walls explain all the widths together wins over a big room that has a
 * wall of every length; inside it each view takes its own wall, and opposite
 * walls of equal length are both used before any is shared.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignViews, wallFacing, INSTALLATION_BOX_MM } from '@/lib/vectorPlan/viewWalls';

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

test('of two equally long opposite walls, the view with a door takes the wall with the door', () => {
  const room = [
    { roomKey: 'b', name: 'north', lengthMm: 2700, door: true },
    { roomKey: 'b', name: 'south', lengthMm: 2700, door: false },
    { roomKey: 'b', name: 'east', lengthMm: 1450, door: false },
    { roomKey: 'b', name: 'west', lengthMm: 1450, door: false },
  ];
  // The vanity wall (no door) listed first: without the door it would take the north wall.
  const fits = assignViews([{ widthMm: 2770, door: false }, { widthMm: 2771, door: true }], room);
  assert.equal(fits[0]?.page.name, 'south');
  assert.equal(fits[1]?.page.name, 'north');
});

test('a side that steps (a niche under the vanity) is one wall as long as its span', () => {
  const p = (name: string, x0: number, x1: number, y: number, lengthMm = x1 - x0) =>
    ({ roomKey: 'b', name, lengthMm, start: { x: x0, y }, end: { x: x1, y }, direction: 'south' as const });
  const room = [p('s1', 0, 1380, 1000), p('s2', 1440, 2700, 1140), { roomKey: 'b', name: 'n', lengthMm: 2000 }];
  const [fit] = assignViews([2770], room);
  assert.equal(fit?.page.name, 's1', 'opens the longest page of the side');
  assert.equal(fit?.spanMm, 2700);
});

test("a wall's facing is its outward normal, also in an L-shaped room", () => {
  const L = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 1000 }, { x: 1000, y: 1000 }, { x: 1000, y: 3000 }, { x: 0, y: 3000 }];
  assert.equal(wallFacing(L[0], L[1], L), 'north');
  assert.equal(wallFacing(L[2], L[3], L), 'south', 'the inner south wall of the L, though the centre lies below it');
  assert.equal(wallFacing(L[3], L[4], L), 'east');
  assert.equal(wallFacing(L[5], L[0], L), 'west');
});

test("a WC's elevation may run an installation box's depth past the plan's side, never shorter", () => {
  const room = (slackMm: number) => [
    { roomKey: 'wc', name: 'e', lengthMm: 1101, slackMm },
    { roomKey: 'wc', name: 'n', lengthMm: 840, slackMm },
  ];
  assert.ok((assignViews([1330], room(0))[0]?.off ?? 1) > 0.2, 'without the box: 21 % off');
  assert.equal(assignViews([1330], room(INSTALLATION_BOX_MM))[0]?.off, 0);
  assert.ok((assignViews([700], room(INSTALLATION_BOX_MM))[0]?.off ?? 0) > 0.1, 'a shorter view is not forgiven');
});

test('the box does not choose the room: a room is picked on plain lengths', () => {
  const pages = [
    { roomKey: 'wc', name: 'e', lengthMm: 900, slackMm: INSTALLATION_BOX_MM },
    { roomKey: 'hall', name: 'h', lengthMm: 1100 },
  ];
  assert.equal(assignViews([1100], pages)[0]?.page.roomKey, 'hall');
});
