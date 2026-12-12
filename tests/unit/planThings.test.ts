/**
 * What a drawn thing IS comes from the vision model's word for a cut-out around it, where it was asked; the drawing
 * says where and how big (beslut 12 dec importens steg (A)). Sorting by size in mm wobbled with the scale: a toilet
 * at one scale was a basin at the next, a wardrobe was there at one and gone at another.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyFixtures, classOfWord, readTwice } from '../../src/lib/vectorPlan/fixtures';
import type { Fixture } from '../../src/lib/vectorPlan/fixtureShapes';
import { parseThings, thingsRequest, MAX_THINGS } from '../../supabase/functions/_shared/planThings';
import { thingCrop } from '../../src/lib/rasterPlan/thingCrops';

const box = (w: number, h: number, more: Partial<Fixture> = {}): Fixture => ({ x: 1000, y: 1000, w, h, rotationDeg: 0, layer: '', room: 0, againstWall: true, inner: false, drains: 0, rounded: false, picture: true, ...more });

test('the word decides the kind whatever the size: a toilet drawn at a basin\'s size is a toilet', () => {
  const f = [box(320, 520)];
  assert.equal(classifyFixtures(f, ['Badrum'], [], ['toilet'])[0].kind, 'toilet');
  assert.equal(classifyFixtures(f, ['Badrum'], [], ['basin'])[0].kind, 'basin');
});

test('the same word at three scales gives the same kind (the wobble test)', () => {
  for (const s of [0.94, 1, 1.06]) {
    const kinds = classifyFixtures([box(600 * s, 600 * s), box(380 * s, 700 * s)], ['Kök', 'Kök'], [], ['fridge_freezer', 'wardrobe']);
    assert.deepEqual(kinds.map((k) => k.kind), ['appliance', 'wardrobe']);
  }
});

test('stairs, floor, a door\'s swing and other drop the box; a laundry\'s counter too', () => {
  for (const w of ['stairs', 'floor', 'door_swing', 'other']) assert.equal(classOfWord(w, 'Hall', []), null);
  assert.equal(classOfWord('counter', 'Tvätt', []), null);
  assert.equal(classOfWord('counter', 'Kök', [])?.kind, 'kitchen_unit');
  assert.equal(classifyFixtures([box(600, 900)], ['Hall'], [], ['stairs'])[0].kind, 'object');
});

test('a code in the box says which one: SK a pantry, ST a cleaning cupboard, K a fridge', () => {
  assert.equal(classOfWord('cupboard', 'Kök', ['SK'])?.objectId, 'pantry_cabinet');
  assert.equal(classOfWord('cupboard', 'Kök', ['ST'])?.objectId, 'cleaning_cupboard');
  assert.equal(classOfWord('cupboard', 'Kök', [])?.objectId, 'cupboard_tall');
  assert.equal(classOfWord('fridge_freezer', 'Kök', ['K'])?.objectId, 'refrigerator');
  assert.equal(classOfWord('fridge_freezer', 'Kök', ['K/F'])?.objectId, 'fridge_freezer');
  assert.equal(classOfWord('washing_machine', 'Hall', [])?.objectId, 'plumbing_washing_machine');
});

test('a counter called a sink, holding the sink\'s smaller box, is still the counter', () => {
  const counter = box(1670, 800, { x: 1000 }), sink = box(650, 800, { x: 1090 });
  const kinds = classifyFixtures([counter, sink], ['Kök', 'Kök'], [], ['kitchen_sink', 'kitchen_sink']);
  assert.deepEqual(kinds.map((k) => k.kind), ['kitchen_unit', 'kitchen_sink']);
});

test('without words the rules stand as before', () => {
  assert.equal(classifyFixtures([box(400, 650)], ['Badrum'])[0].kind, 'toilet');
});

test('one basin read as two pockets beside its tap is one thing; two basins side by side stay two', () => {
  const a = box(255, 575, { x: 1000 }), b = box(320, 500, { x: 1108 });
  const kinds = classifyFixtures([a, b], ['Badrum', 'Badrum'], [], ['basin', 'basin']);
  assert.equal(readTwice([a, b], kinds).size, 1);
  const c = box(500, 400, { x: 1000 }), d = box(500, 400, { x: 1520 });
  assert.equal(readTwice([c, d], classifyFixtures([c, d], ['Badrum', 'Badrum'], [], ['basin', 'basin'])).size, 0);
});

test('the answer is read line by line, unknown words and numbers out of range are null', () => {
  assert.deepEqual(parseThings('Looking...\n1: toilet\n2: **basin**\n3: sofa\n7: hob', 3), ['toilet', 'basin', null]);
  assert.deepEqual(parseThings('Picture 2: wardrobe', 2), [null, 'wardrobe']);
});

test('every cut-out is numbered before its picture, at most the cap, the question last', () => {
  const body = thingsRequest('m', Array.from({ length: MAX_THINGS + 3 }, () => 'x'));
  const content = body.messages[0].content as { type: string; text?: string }[];
  assert.equal(content.filter((c) => c.type === 'image').length, MAX_THINGS);
  assert.equal(content[0].text, 'Picture 1:');
  assert.match(content[content.length - 1].text ?? '', /red dot/);
});

test('the cut-out holds the box, has a red dot in the middle and is grey outside the picture', () => {
  const img = { width: 50, height: 50, data: new Uint8Array(50 * 50 * 4).fill(255) };
  const c = thingCrop(img, { x: 2, y: 2, w: 10, h: 10 });
  assert.equal(c.width, 260);
  const at = (x: number, y: number) => [...c.data.slice((y * 260 + x) * 3, (y * 260 + x) * 3 + 3)];
  assert.deepEqual(at(130, 130), [255, 0, 0]);
  assert.deepEqual(at(0, 0), [200, 200, 200]);
  assert.deepEqual(at(200, 200), [255, 255, 255]);
});
