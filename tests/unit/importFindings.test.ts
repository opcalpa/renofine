/**
 * The import confirmation's register: the frame always goes in without a
 * tick, furnishings are listed per kind with a tick, nothing found = no row,
 * and an unticked kind is exactly what the commit leaves out.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasFloorPatterns, importFindings, skippedKinds } from '@/components/floormap/editor/importFindings';

const found = {
  rooms: 6,
  walls: 14,
  doors: 5,
  passages: 0,
  windows: 2,
  fixtures: ['wardrobe', 'wardrobe', 'bathtub', 'object'] as const,
  floorPatterns: true,
};

test('the frame is listed without ticks, empty kinds are not listed', () => {
  const rows = importFindings({ ...found, fixtures: [...found.fixtures] });
  const frame = rows.filter((r) => r.group === 'frame');
  assert.deepEqual(frame.map((r) => r.id), ['rooms', 'walls', 'doors', 'windows']);
  assert.ok(frame.every((r) => !r.optional));
  assert.equal(rows.find((r) => r.id === 'passages'), undefined);
});

test('furnishings are one ticked row per kind, with their count, unnamed last', () => {
  const rows = importFindings({ ...found, fixtures: [...found.fixtures] }).filter((r) => r.group === 'furnishing');
  assert.deepEqual(rows.map((r) => [r.id, r.count]), [['fixture:wardrobe', 2], ['fixture:bathtub', 1], ['fixture:object', 1]]);
  assert.ok(rows.every((r) => r.optional));
});

test('the floor row says the pattern is there, not how many areas', () => {
  const floor = importFindings({ ...found, fixtures: [] }).find((r) => r.id === 'floorPatterns');
  assert.ok(floor?.presence);
  assert.equal(importFindings({ ...found, fixtures: [], floorPatterns: false }).find((r) => r.id === 'floorPatterns'), undefined);
});

test('an unticked kind is skipped; an unticked frame row cannot be', () => {
  const rows = importFindings({ ...found, fixtures: [...found.fixtures] });
  assert.deepEqual(skippedKinds(rows, new Set(['fixture:wardrobe', 'walls'])), ['wardrobe']);
});

test('hatching off the plan (the title block) is not floor', () => {
  const room = { points: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }] };
  const titleBlock = { x: 900, y: 900, w: 100, h: 50, dots: 0, strokes: 300 };
  const carpet = { x: 10, y: 10, w: 50, h: 50, dots: 400, strokes: 0 };
  assert.equal(hasFloorPatterns([titleBlock], [room], 7.056), false);
  assert.equal(hasFloorPatterns([carpet], [room], 7.056), true);
});

test('a floor that lands on the rooms is one optional row with rooms and zones counted', () => {
  const rows = importFindings({ ...found, fixtures: [], floorRooms: 6, floorZones: 4 });
  const floor = rows.find((r) => r.id === 'floors');
  assert.ok(floor);
  assert.equal(floor.optional, true);
  assert.deepEqual(floor.params, { rooms: 6, zones: 4 });
  assert.equal(rows.find((r) => r.id === 'floorPatterns'), undefined, 'the yes/no row gives way');
});
