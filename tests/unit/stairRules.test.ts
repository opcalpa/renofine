/**
 * Stairs drawn from their size (stairRules.ts): the storey gives the steps, the run gives the
 * going, the plan breaks the stair at the cut plane, and plan, wall view and 3D count the same steps.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stairElevation, stairLayout, stairMeasures, stairPlan, stairRisers, stairSolids, type StairSpec } from '@/components/floormap/objectLibrary/grammar/stairRules';

const straight: StairSpec = { kind: 'stair', form: 'straight' };

test('a straight stair in a 2.7 m storey: 15 steps of 180, a comfortable going', () => {
  const m = stairMeasures(straight, { w: 1000, d: 4050 }, 2700);
  assert.equal(m.risers, 15);
  assert.equal(Math.round(m.riseMM), 180);
  assert.ok(m.goingMM > 280 && m.goingMM < 300, `going ${m.goingMM}`);
  assert.equal(m.comfortable, true);
});

test('a stair squeezed into a short run says it is steep', () => {
  assert.equal(stairMeasures(straight, { w: 1000, d: 2400 }, 2700).comfortable, false);
});

test('the plan: silhouette first on paper, treads above the cut dashed, a dot and an arrow', () => {
  const prims = stairPlan(straight, { w: 1000, d: 4050 }, { heightMM: 2700 });
  assert.equal(prims[0].t, 'poly');
  assert.equal((prims[0] as { fill?: string }).fill, 'paper');
  const treads = prims.filter((p) => p.t === 'poly' && (p as { closed?: boolean }).closed).slice(1);
  assert.equal(treads.length, 14);
  // 1 100 mm at 180 a step: the cut passes through the seventh tread (1 080 → 1 260), the seven above it are dashed.
  assert.equal(treads.filter((p) => p.line === 'hidden').length, 7);
  assert.ok(prims.some((p) => p.t === 'circle'), 'the walking line starts with a dot');
});

test('the wall view and 3D count the same steps as the plan', () => {
  const elevation = stairElevation({ w: 1000, d: 2700 });
  assert.equal(elevation.length - 1, stairRisers(2700) - 1);
  const solids = stairSolids(straight, { w: 1000, d: 4050 }, 2700);
  assert.equal(solids.length, 14);
  assert.equal(Math.round(solids[solids.length - 1].top), 2700 - 180);
});

test('an L with a landing turns right by default and mirrors when it turns left', () => {
  const spec: StairSpec = { kind: 'stair', form: 'l', landing: true };
  const right = stairLayout(spec, { w: 2350, d: 2350 }, 2700);
  const left = stairLayout(spec, { w: 2350, d: 2350 }, 2700, 'left');
  assert.ok(right.landing, 'a landing');
  assert.equal(right.treads.length + 1 + 1, stairRisers(2700));
  const lastRight = right.walk[right.walk.length - 1], lastLeft = left.walk[left.walk.length - 1];
  assert.ok(lastRight.x > 2000 && lastLeft.x < 350, 'the second flight runs right, or left');
});

test('a spiral turns round its post; its treads are thin', () => {
  const spec: StairSpec = { kind: 'stair', form: 'spiral' };
  const layout = stairLayout(spec, { w: 1400, d: 1400 }, 2700);
  assert.ok(layout.post);
  const solids = stairSolids(spec, { w: 1400, d: 1400 }, 2700);
  const tread = solids[0];
  assert.ok(tread.top - tread.bottom <= 60);
});
