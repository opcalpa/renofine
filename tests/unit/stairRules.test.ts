/**
 * Stairs drawn from their size (stairRules.ts): the storey gives the steps, the run gives the
 * going, the plan breaks the stair at the cut plane, and plan, wall view and 3D count the same steps.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stairProfile, stairProjected, stairViewPrims } from '@/components/floormap/elevation/stairView';
import { RAIL_MM, stairElevation, stairLayout, stairMeasures, stairPlan, stairRail, stairRisers, stairSolids, straightRunFor, type StairSpec } from '@/components/floormap/objectLibrary/grammar/stairRules';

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

const lLanding: StairSpec = { kind: 'stair', form: 'l', landing: true };
const lWinders: StairSpec = { kind: 'stair', form: 'l' };
const u: StairSpec = { kind: 'stair', form: 'u' };

test('L and U count their steps from the storey; the landing is no step, the winders are', () => {
  for (const [spec, dims] of [[lLanding, { w: 2350, d: 2350 }], [lWinders, { w: 2350, d: 2350 }], [u, { w: 2050, d: 2900 }]] as const) {
    const m = stairMeasures(spec, dims, 2700);
    assert.equal(m.risers, 15, `${spec.form}${spec.landing ? ' vilplan' : ''}: 15 steg`);
    assert.equal(Math.round(m.riseMM), 180);
    const layout = stairLayout(spec, dims, 2700);
    // Every rise is a step up: the treads, the landing's one level, and the last onto the floor above.
    assert.equal(layout.treads.length + (layout.landing ? 1 : 0) + 1, 15);
    // 3D: the highest tread is one rise under the floor above; the landing sits among them.
    const solids = stairSolids(spec, dims, 2700);
    const tops = solids.map((s) => Math.round(s.top)).sort((a, b) => a - b);
    assert.equal(tops[tops.length - 1], 2520);
    assert.equal(new Set(tops).size, tops.length, 'each step and the landing at a level of its own');
  }
});

test('the library L and U are comfortable: their straight treads are the going, not the walk over the landing', () => {
  for (const [spec, dims] of [[lLanding, { w: 2750, d: 2750 }], [lWinders, { w: 2500, d: 2500 }], [u, { w: 2050, d: 2900 }]] as const) {
    const m = stairMeasures(spec, dims, 2700);
    assert.ok(m.goingMM >= 250 && m.goingMM <= 300, `${spec.form}: ${Math.round(m.goingMM)}`);
    assert.equal(m.comfortable, true);
  }
  // Squeezed, an L says so.
  assert.equal(stairMeasures(lLanding, { w: 2000, d: 2000 }, 2700).comfortable, false);
});

test('3D: an L or U is a flight with room under it, the landing a slab', () => {
  const solids = stairSolids(lLanding, { w: 2750, d: 2750 }, 2700);
  const top = solids.reduce((a, s) => (s.top > a.top ? s : a));
  assert.ok(top.bottom > 1500, 'the top step is not a column from the floor');
  const landing = solids[solids.length - 1];
  assert.equal(Math.round(landing.top - landing.bottom), 200);
});

test('the plan breaks an L with winders on a straight tread, never across a wedge', () => {
  const prims = stairPlan(lWinders, { w: 2350, d: 2350 }, { heightMM: 2700 });
  const layout = stairLayout(lWinders, { w: 2350, d: 2350 }, 2700);
  assert.ok(layout.windersAt > 0);
  // The break is the open polyline of six points; it lies within the last straight tread before the winders.
  const cut = prims.find((p) => p.t === 'poly' && !p.closed && p.pts.length === 12) as { pts: number[] };
  const tread = layout.treads[layout.windersAt - 1];
  const ys = tread.map((p) => p.y);
  for (let i = 1; i < cut.pts.length; i += 2) assert.ok(cut.pts[i] >= Math.min(...ys) - 80 && cut.pts[i] <= Math.max(...ys) + 80);
});

test('turning the other way mirrors the L and U, and the rail goes with them', () => {
  for (const spec of [lLanding, u]) {
    const dims = spec.form === 'u' ? { w: 2050, d: 2900 } : { w: 2350, d: 2350 };
    const r = stairRail(spec, dims, 2700, 'right')!;
    const l = stairRail(spec, dims, 2700, 'left')!;
    r.forEach((p, i) => assert.ok(Math.abs(p.x - (dims.w - l[i].x)) < 1e-6));
  }
});

test('the rail runs on the open side, 900 over the treads, rising bottom to top', () => {
  const rail = stairRail(lLanding, { w: 2350, d: 2350 }, 2700)!;
  const layout = stairLayout(lLanding, { w: 2350, d: 2350 }, 2700);
  assert.equal(rail[0].z, 180 + RAIL_MM);
  for (let i = 1; i < rail.length; i++) assert.ok(rail[i].z >= rail[i - 1].z);
  // The inner corner: the landing's corner toward the room, not the walls' corner.
  assert.ok(rail.some((p) => p.x === 1000 && p.y === 1000));
  assert.ok(layout.landing);
  assert.equal(stairRail(straight, { w: 1000, d: 4050 }, 2700), null);
});

test('the wall view of an L: the flight along the wall a sawtooth, the one coming at you its risers', () => {
  // Seen from the room toward the wall behind the stair (its back): +x runs right, its front comes at you.
  const prims = stairProjected(lLanding, { w: 2350, d: 2350 }, 2700, 'right', { along: { x: 1, y: 0 }, toward: { x: 0, y: 1 } });
  const skyline = prims[0] as { pts: number[] };
  const xs = skyline.pts.filter((_, i) => i % 2 === 0);
  assert.equal(Math.round(Math.max(...xs) - Math.min(...xs)), 2350);
  // Over the first flight (the left metre) the landing's top, 8 rises up; at the far right the last tread, 14.
  const ys = skyline.pts.filter((_, i) => i % 2 === 1);
  assert.equal(Math.round(2700 - Math.max(...ys.filter((y) => y < 2700))), 8 * 180);
  assert.equal(Math.round(2700 - Math.min(...ys)), 14 * 180);
  // The view draws every step: 13 treads and the landing between the two silhouettes.
  assert.equal(prims.length, 14 + 2);
  assert.equal(stairViewPrims(u, { w: 2050, h: 2700 }, { faceOn: true, climbsRight: true, axes: { along: { x: 1, y: 0 }, toward: { x: 0, y: 1 } }, plan: { w: 2050, d: 2900 } })[0].t, 'poly');
});

test('Carl 30 okt: a straight stair dragged shorter gets fewer steps at the same going, not squeezed ones', () => {
  const short = stairMeasures(straight, { w: 1000, d: 2430 }, 2700);
  assert.equal(short.risers, 9);
  assert.equal(Math.round(short.goingMM), 270);
  assert.equal(Math.round(short.riseMM), 300);
  assert.equal(short.comfortable, false);
  assert.equal(stairLayout(straight, { w: 1000, d: 2430 }, 2700).treads.length, 9);
  // Wall view (sawtooth from the side, risers face on) and 3D count the same nine.
  assert.equal(stairSolids(straight, { w: 1000, d: 2430 }, 2700).length, 9);
  assert.equal(stairProfile({ w: 2430, h: 2700 }, true)[0].t === 'poly' && (stairProfile({ w: 2430, h: 2700 }, true)[0] as { pts: number[] }).pts.length, 2 * (1 + 2 * 9 + 2));
  assert.equal(stairElevation({ w: 1000, d: 2700 }, 2430).length, 9);
});

test('a half-storey stair (entrance half a level down): five steps at 270, no cut since it never reaches 1.1 m', () => {
  const half = stairMeasures(straight, { w: 1000, d: straightRunFor(900) }, 900);
  assert.equal(half.risers, 5);
  assert.equal(Math.round(half.riseMM), 180);
  assert.equal(half.comfortable, true);
  const plan = stairPlan(straight, { w: 1000, d: straightRunFor(900) }, { heightMM: 900 });
  assert.equal(plan.filter((p) => 'line' in p && p.line === 'hidden').length, 0);
});

test('the cut is a small break, not a zigzag across the stair', () => {
  const plan = stairPlan(straight, { w: 1000, d: 4050 }, { heightMM: 2700 });
  const cut = plan.find((p) => p.t === 'poly' && !('closed' in p && p.closed) && (p as { pts: number[] }).pts.length === 12) as { pts: number[] };
  const xs = cut.pts.filter((_, i) => i % 2 === 0), ys = cut.pts.filter((_, i) => i % 2 === 1);
  // The four middle points lie within 60 mm of the line's middle.
  const mx = (xs[0] + xs[5]) / 2, my = (ys[0] + ys[5]) / 2;
  for (let i = 1; i <= 4; i++) assert.ok(Math.hypot(xs[i] - mx, ys[i] - my) <= 60, `point ${i}`);
});
