/** A worktop read as its sink (docs/placeringsregler.md, rule 9): ho01's kitchen came in with a sink 2 172 mm wide. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Fixture } from '@/lib/vectorPlan/fixtureShapes';
import { classifyFixtures, fixtureClass } from '@/lib/vectorPlan/fixtures';
import { sinksInCounters } from '@/lib/vectorPlan/sinkInCounter';
import { pictureFixtures } from '@/lib/rasterPlan/pictureFixtures';

const box = (x: number, y: number, w: number, h: number, extra: Partial<Fixture> = {}): Fixture =>
  ({ x, y, w, h, rotationDeg: w >= h ? 0 : 90, layer: '', room: 0, againstWall: true, inner: true, drains: 1, rounded: false, picture: true, ...extra });
const read = (fixtures: Fixture[], words: string[]) => sinksInCounters(fixtures, classifyFixtures(fixtures, ['Kök'], [], words));

test('a sink as long as the counter is the counter, with an ordinary sink where the bowl is drawn', () => {
  const { fixtures, kinds, from } = read([box(2000, 300, 2172, 470, { bowl: { x: 2400, y: 290 } })], ['kitchen_sink']);
  assert.deepEqual(kinds.map((k) => k.kind), ['kitchen_unit', 'kitchen_sink']);
  assert.deepEqual([fixtures[1].x, fixtures[1].y, fixtures[1].w, fixtures[1].h], [2400, 300, 470, 470]);
  assert.deepEqual(from, [0, 0]);
});

test('it stays so when the home is laid in at another size, and its sink never reaches past the counter', () => {
  const { fixtures } = read([box(300, 2000, 470, 2172, { bowl: { x: 300, y: 3080 } })], ['kitchen_sink']);
  assert.equal(fixtures[1].y + fixtures[1].h / 2, 2000 + 2172 / 2);
  const larger = fixtures.map((f) => ({ ...f, w: f.w * 1.6, h: f.h * 1.6 }));
  assert.deepEqual(classifyFixtures(larger, ['Kök']).map((k) => k.kind), ['kitchen_unit', 'kitchen_sink']);
});

test('a counter whose sink was read by itself too gets no second one', () => {
  const { kinds } = read([box(2000, 300, 1575, 441), box(2060, 300, 600, 441)], ['kitchen_sink', 'kitchen_sink']);
  assert.deepEqual(kinds.map((k) => k.kind), ['kitchen_unit', 'kitchen_sink']);
});

test('an ordinary sink, a wide one too, and a line drawing’s are left alone', () => {
  const sinks = [box(1000, 300, 600, 600), box(3000, 300, 544, 928), box(5000, 300, 1800, 600, { picture: undefined })];
  const kinds = sinks.map(() => fixtureClass('kitchen_sink'));
  assert.deepEqual(sinksInCounters(sinks, kinds).kinds, kinds);
});

test('the bowl is found where it is drawn in the counter', () => {
  // A room 200 × 100 px at 25 mm: a counter 100 × 24 along its top, a bowl 14 × 14 in it, off its middle.
  const W = 200, H = 100;
  const drawn = new Uint8Array(W * H), labels = new Int32Array(W * H).fill(1);
  const frame = (x0: number, y0: number, x1: number, y1: number) => {
    for (let x = x0; x <= x1; x++) drawn[y0 * W + x] = drawn[y1 * W + x] = 1;
    for (let y = y0; y <= y1; y++) drawn[y * W + x0] = drawn[y * W + x1] = 1;
  };
  frame(40, 2, 140, 26);
  frame(110, 7, 125, 22);
  const counter = pictureFixtures(drawn, labels, W, H, 25, [W * H]).find((f) => f.w > 2000);
  assert.ok(counter?.bowl && Math.abs(counter.bowl.x / 25 - 118) <= 1, `bowl at ${counter?.bowl?.x}`);
});
