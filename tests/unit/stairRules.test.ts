/**
 * Stairs drawn from their size (stairRules.ts): the storey gives the steps, the run gives the
 * going, the plan breaks the stair at the cut plane, and plan, wall view and 3D count the same steps.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stairProfile, stairViewPrims } from '@/components/floormap/elevation/stairView';
import { stairElevation, stairLayout, stairMeasures, stairPlan, stairRisers, stairSolids, type StairSpec } from '@/components/floormap/objectLibrary/grammar/stairRules';

const straight: StairSpec = { kind: 'stair', form: 'straight' };

test('a straight stair in a 2.7 m storey: 4 050 / 270 = 15 steps, 2 700 / 15 = 180', () => {
  const m = stairMeasures(straight, { w: 1000, d: 4050 }, 2700);
  assert.equal(m.risers, 15);
  assert.equal(Math.round(m.riseMM), 180);
  assert.equal(Math.round(m.goingMM), 270);
  assert.equal(stairLayout(straight, { w: 1000, d: 4050 }, 2700).treads.length, 15);
  assert.equal(m.comfortable, true);
});

test('a higher storey gives more steps, never a steeper one', () => {
  const m = stairMeasures(straight, { w: 1000, d: 4590 }, 3060);
  assert.equal(m.risers, 17);
  assert.equal(Math.round(m.riseMM), 180);
  assert.equal(Math.round(m.goingMM), 270);
});

test('a stair squeezed into a short run says it is steep', () => {
  assert.equal(stairMeasures(straight, { w: 1000, d: 2400 }, 2700).comfortable, false);
});

test('the plan: silhouette first on paper, treads above the cut dashed, a dot and an arrow', () => {
  const prims = stairPlan(straight, { w: 1000, d: 4050 }, { heightMM: 2700 });
  assert.equal(prims[0].t, 'poly');
  assert.equal((prims[0] as { fill?: string }).fill, 'paper');
  const treads = prims.filter((p) => p.t === 'poly' && (p as { closed?: boolean }).closed).slice(1);
  assert.equal(treads.length, 15);
  // 1 100 mm at 180 a step: the cut passes through the seventh tread (1 080 → 1 260), the eight above it are dashed.
  assert.equal(treads.filter((p) => p.line === 'hidden').length, 8);
  assert.ok(prims.some((p) => p.t === 'circle'), 'the walking line starts with a dot');
});

test('the wall view and 3D count the same steps as the plan', () => {
  const elevation = stairElevation({ w: 1000, d: 2700 });
  assert.equal(elevation.length - 1, stairRisers(2700) - 1);
  const solids = stairSolids(straight, { w: 1000, d: 4050 }, 2700);
  assert.equal(solids.length, 15);
  assert.equal(Math.round(solids[solids.length - 1].top), 2700);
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

test('the wall view from the side: a sawtooth of the same 15 steps, climbing the way the stair does', () => {
  const [profile] = stairProfile({ w: 4050, h: 2700 }, true);
  assert.equal(profile.t, 'poly');
  const pts = (profile as { pts: number[] }).pts;
  const xy = Array.from({ length: pts.length / 2 }, (_, i) => ({ x: pts[2 * i], y: pts[2 * i + 1] }));
  // A riser goes straight up: count the vertical edges going up between floor and storey.
  const risers = xy.slice(1).filter((p, i) => Math.abs(p.x - xy[i].x) < 0.01 && p.y < xy[i].y).length;
  assert.equal(risers, 15);
  assert.equal(Math.round(Math.min(...xy.map((p) => p.y))), 0, 'the top step reaches the floor above');
  // Climbing left: the first riser stands at the right end.
  const [left] = stairProfile({ w: 4050, h: 2700 }, false);
  const l = (left as { pts: number[] }).pts;
  assert.equal(Math.round(l[2]), 4050);
});

test('the wall view: a straight stair face on shows its risers', () => {
  assert.equal(stairViewPrims(straight, { w: 1000, h: 2700 }, { faceOn: true, climbsRight: true }).length, 15);
});

test('the wall view: a spiral is its post and its treads winding up, not a stack of equal boxes', () => {
  const prims = stairViewPrims({ kind: 'stair', form: 'spiral' }, { w: 1400, h: 2700 }, { faceOn: false, climbsRight: true });
  const treads = prims.slice(0, -1) as { x: number; w: number }[];
  assert.equal(treads.length, 14, 'the same treads as the plan');
  const post = prims[prims.length - 1] as { h: number; w: number };
  assert.equal(post.h, 2700);
  assert.equal(post.w, 150);
  // Winding: the treads do not all sit at the same place across the view.
  assert.ok(new Set(treads.map((t) => Math.round(t.x))).size > 4);
});
