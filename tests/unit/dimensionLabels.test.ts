/**
 * Demot 21 okt: "2 200" was written across the basin. A length steps aside for an object, first to
 * the wall's other side, then along the wall, and is written where it was when nothing is free. A
 * room name still wins outright: the length is left out, as before.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dimensionLabels } from '@/components/floormap/editor/geometry/dimensionLabels';

const run = { ids: ['w'], a: { x: 0, y: 0 }, b: { x: 220, y: 0 } }; // world units: 1 = 10 mm
const zoom = 10;
const box = (x0: number, y0: number, x1: number, y1: number) => ({ x0, y0, x1, y1 });

test('with nothing in the way the length sits in the middle, above the line', () => {
  const [d] = dimensionLabels([run], zoom);
  assert.match(d.text, /^2\s200 mm$/);
  assert.equal(d.x, 110);
  assert.ok(d.offsetY > 0);
});

test('an object above the middle sends the length to the wall\'s other side', () => {
  const [above] = dimensionLabels([run], zoom);
  const [d] = dimensionLabels([run], zoom, [], [box(90, -20, 130, -0.2)]);
  assert.equal(d.x, 110);
  assert.ok(d.offsetY < above.offsetY - 1, 'below the line');
});

test('an object on both sides of the middle sends the length along the wall', () => {
  const basin = box(85, -20, 135, 20);
  const [d] = dimensionLabels([run], zoom, [], [basin]);
  assert.notEqual(d.x, 110);
  assert.ok(d.x + d.width / 2 < basin.x0 || d.x - d.width / 2 > basin.x1);
});

test('with no free place the length is still written in the middle', () => {
  const [d] = dimensionLabels([run], zoom, [], [box(-10, -30, 230, 30)]);
  assert.equal(d.x, 110);
});

test('an outlet at the room face never turns the room length into the outside length', () => {
  // Våg 4: a 4 000 kitchen wall read 4 300 once outlets stood at it. The room lies on the front
  // (below), the outside face 4 300 above; the length steps along its own face, never across.
  const wall = { ids: ['w'], a: { x: 0, y: 0 }, b: { x: 400, y: 0 } };
  const faces = () => ({ front: 400, back: 430, halfThickness: 7.5, roomSide: 'front' as const });
  const [before] = dimensionLabels([wall], zoom, [], [], faces);
  assert.match(before.text, /^4\s000 mm$/);
  const outlet = box(before.x - 3, 0.2, before.x + 3, 40); // the room (front) is below the line
  const [d] = dimensionLabels([wall], zoom, [], [outlet], faces);
  assert.match(d.text, /^4\s000 mm$/, 'still the room face');
  assert.equal(d.face, before.face);
  assert.notEqual(d.x, before.x, 'moved along the wall instead');
});

test('a room name in the middle leaves the length out, objects or not', () => {
  assert.equal(dimensionLabels([run], zoom, [box(100, -3, 120, 3)]).length, 0);
});
