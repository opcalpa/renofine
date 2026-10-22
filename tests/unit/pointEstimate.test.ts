/**
 * El och VVS per punkt (takeoff-from-the-drawing step 4): rooms drawn with
 * outlets, switches and spots are estimated per point, not per m² floor; a room
 * the planner never counted keeps the floor-area estimate.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateTaskMultiRoom, type RecipeRoom } from '@/lib/materialRecipes';
import { tradePoints, drawnObjectCounts } from '@/lib/pointEstimate';

const drawn = (area: number, objects: Array<[string, number]>): RecipeRoom => ({
  dimensions: { area_sqm: area, takeoff: { floor_sqm: area, objects: objects.map(([def, count]) => ({ def, name_key: '', name: def, count })) } },
});
const el = { title: 'El kök', cost_center: 'electrical' };
const vvs = { title: 'VVS badrum', cost_center: 'plumbing' };

test('two drawn rooms, known counts ⇒ known hours: points × hours each', () => {
  const kitchen = drawn(12, [['double_outlet', 6], ['light_switch', 2], ['spotlight', 4], ['base_cabinet', 5]]);
  const hall = drawn(6, [['single_outlet', 1], ['dimmer_switch', 1], ['ceiling_lamp', 1]]);
  const r = estimateTaskMultiRoom(el, [kitchen, hall], { electrical_hours_per_point: 1.5 })!;
  assert.ok(r.points);
  assert.equal(r.points.points, 15);
  assert.deepEqual(r.points.groups, [
    { group: 'outlet', count: 7 },
    { group: 'switch', count: 3 },
    { group: 'spot', count: 4 },
    { group: 'lamp', count: 1 },
  ]);
  assert.equal(r.estimatedHours, 22.5);
  assert.deepEqual(r.points.rooms, [{ points: 12, areaSqm: 0 }, { points: 3, areaSqm: 0 }]);
});

test('the default is 1 h per el point and 3 h per VVS point; a double vanity is two taps', () => {
  const bath = drawn(5, [['plumbing_toilet_wall_hung', 1], ['plumbing_vanity_double', 1], ['plumbing_floor_drain', 1], ['plumbing_shower_set', 1], ['double_outlet', 2]]);
  const r = estimateTaskMultiRoom(vvs, [bath])!;
  assert.equal(r.points!.points, 5);
  assert.equal(r.estimatedHours, 15);
  assert.equal(estimateTaskMultiRoom(el, [bath])!.estimatedHours, 2);
});

test('a room not drawn keeps the m² estimate; mixed with a drawn one, both count', () => {
  const undrawn: RecipeRoom = { dimensions: { area_sqm: 9 } };
  const plain = estimateTaskMultiRoom(el, [undrawn])!;
  assert.equal(plain.points, null);
  assert.equal(plain.estimatedHours, 3); // 9 m² ÷ 3 m²/h
  const kitchen = drawn(12, [['double_outlet', 4]]);
  const mixed = estimateTaskMultiRoom(el, [kitchen, undrawn])!;
  assert.equal(mixed.points!.points, 4);
  assert.equal(mixed.points!.areaSqm, 9);
  assert.equal(mixed.estimatedHours, 7); // 4 × 1 h + 9 ÷ 3
});

test('a drawn room with no points of the trade is estimated by area', () => {
  const kitchen = drawn(12, [['base_cabinet', 4]]);
  const r = estimateTaskMultiRoom(el, [kitchen])!;
  assert.equal(r.points, null);
  assert.equal(r.estimatedHours, 4);
});

test('painting is never per point', () => {
  const kitchen = drawn(12, [['double_outlet', 4]]);
  assert.equal(estimateTaskMultiRoom({ title: 'Måla' }, [{ ...kitchen, dimensions: { ...kitchen.dimensions, perimeter_mm: 14000 } }])!.points, null);
});

test('counts are read defensively off the rooms row', () => {
  assert.equal(drawnObjectCounts(null), null);
  assert.equal(drawnObjectCounts({ takeoff: { floor_sqm: 3 } }), null);
  assert.deepEqual(drawnObjectCounts({ takeoff: { objects: [{ def: 'x', count: 2 }, { bad: 1 }] } }), [{ def: 'x', count: 2 }]);
  assert.equal(tradePoints([{ def: 'kitchen_sink', count: 1 }, { def: 'dishwasher', count: 1 }], 'plumbing').points, 2);
});
