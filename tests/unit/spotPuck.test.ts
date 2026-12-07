/**
 * A Spot with more than one spot is a puck (Carl 2026-12-07): a round plate
 * with its spots in a ring, drawn in the plan, the wall view and 3D.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightElevation, lightPlan, puckHeads, spotHeads } from '@/components/floormap/objectLibrary/grammar/lightRules';

const spec = { kind: 'light', form: 'spot' } as const;

test('en spot är en spot; ett satt antal är antalet', () => {
  assert.equal(spotHeads(undefined), 1);
  assert.equal(spotHeads(0), 1);
  assert.equal(spotHeads(3), 3);
});

test('puckens spottar ligger inne i plattan och krockar inte med varandra', () => {
  for (const n of [2, 3, 4]) {
    const { heads, headR } = puckHeads(n);
    assert.equal(heads.length, n);
    for (const p of heads) assert.ok(Math.hypot(p.x, p.y) + headR <= 1, `${n}: head inside the plate`);
    const gap = Math.hypot(heads[0].x - heads[1].x, heads[0].y - heads[1].y);
    assert.ok(gap > 2 * headR, `${n}: heads apart`);
  }
});

test('planen ritar plattan och en ring per spot', () => {
  assert.equal(lightPlan(spec, { w: 300, d: 300 }, { bottomMM: 2400 }).length, 2);
  assert.equal(lightPlan(spec, { w: 300, d: 300 }, { bottomMM: 2400, spots: 3 }).length, 4);
  assert.ok(lightElevation(spec, { w: 300, d: 150 }, { bottomMM: 2400, spots: 3 }).length >= 3);
});
