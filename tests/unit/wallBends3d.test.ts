/**
 * Rounded walls in 3D (rounded-corners-on-polygons, the 3D pass): the wall
 * graph's bend (the contour the plan draws) becomes each wall's curved half in
 * the scene, the straight boxes stop at the tangent, and the curved solid faces
 * out on every side.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { getWallGraph } from '@/components/floormap/editor/geometry/wallGraph';
import { bendCornersInMm, bendSurfaces, toLocal, wallBends } from '@/components/floormap/3d/utils/wallBends';
import { buildWallRenderData } from '@/components/floormap/3d/utils/sceneModel';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
type Radii = { start?: number; end?: number };
const planWall = (id: string, x1: number, y1: number, x2: number, y2: number, radii?: Radii) =>
  ({
    id, type: 'wall', planId: 'p', thicknessMM: 100,
    coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K },
    ...(radii ? { metadata: { cornerRadiiMM: radii } } : {}),
  }) as unknown as FloorMapShape;
const sceneWall = (s: FloorMapShape) => {
  const c = s.coordinates as { x1: number; y1: number; x2: number; y2: number };
  return { ...s, coordinates: { x1: c.x1 / K, y1: c.y1 / K, x2: c.x2 / K, y2: c.y2 / K } } as FloorMapShape;
};
const line = (s: FloorMapShape) => ({ id: s.id, ...(s.coordinates as { x1: number; y1: number; x2: number; y2: number }), thickness: s.thicknessMM ?? 100 });
const dist = (p: { x: number; y: number }, c: { x: number; y: number }) => Math.hypot(p.x - c.x, p.y - c.y);

// Corner at (3000, 0): the top wall comes from the left, the right wall goes down, 300 mm on the inside.
const plan = [planWall('top', 0, 0, 3000, 0, { end: 300 }), planWall('right', 3000, 0, 3000, 2000, { start: 300 })];
const walls = plan.map(sceneWall);
const corners = bendCornersInMm(getWallGraph(plan, 'p'), K);
const bends = wallBends(walls.map(line), corners);

test('the graph contour becomes each wall its half of the bend, in mm', () => {
  assert.equal(corners.length, 1);
  const c = corners[0].fillet.centre;
  assert.ok(Math.abs(c.x - 2650) < 1e-6 && Math.abs(c.y - 350) < 1e-6, `centre ${c.x},${c.y}`);
  const top = bends.get('top')!;
  const right = bends.get('right')!;
  assert.equal(top.length, 1);
  assert.equal(top[0].end, 'end');
  assert.equal(right[0].end, 'start');
  // The straight wall stops at the tangent: 350 mm before the corner on the centre line.
  assert.ok(Math.abs(top[0].along - 2650) < 1e-6, `top along ${top[0].along}`);
  assert.ok(Math.abs(right[0].along - 350) < 1e-6, `right along ${right[0].along}`);
  // The top wall's normal side (-uy, ux) = (0, 1) is the room side, the inside of the bend: 300.
  assert.ok(top[0].front.every((p) => Math.abs(dist(p, c) - 300) < 1e-6));
  assert.ok(top[0].back.every((p) => Math.abs(dist(p, c) - 400) < 1e-6));
  // The right wall runs down: its normal side (-1, 0) is the room too.
  assert.ok(right[0].front.every((p) => Math.abs(dist(p, c) - 300) < 1e-6));
});

test('the bend uses exactly the points of the plan outline', () => {
  const outline = getWallGraph(plan, 'p').outlines.find((o) => o.wallId === 'top')!.points.map((p) => ({ x: p.x / K, y: p.y / K }));
  const top = bends.get('top')![0];
  for (const p of [...top.front, ...top.back]) {
    assert.ok(outline.some((q) => dist(p, q) < 1e-6), `point ${p.x},${p.y} on the plan's outline`);
  }
});

test('the straight pieces stop at the tangent, the bend takes the rest', () => {
  const data = buildWallRenderData(walls, [], [], bends);
  const top = data.get('top')!;
  assert.ok(Math.abs(Math.max(...top.pieces.map((p) => p.end)) - 2650) < 1e-6);
  assert.equal(top.bends?.length, 1);
  const right = data.get('right')!;
  assert.ok(Math.abs(Math.min(...right.pieces.map((p) => p.start)) - 350) < 1e-6);
  // A sharp corner is as before: no bends, the junction decides.
  const sharp = buildWallRenderData(walls, [], []);
  assert.equal(sharp.get('top')!.bends, undefined);
  assert.ok(Math.max(...sharp.get('top')!.pieces.map((p) => p.end)) > 2650);
});

test('the curved solid faces out on every side', () => {
  const top = bends.get('top')![0];
  const frame = { centre: { x: 1500, y: 0 }, u: { x: 1, y: 0 } };
  const s = bendSurfaces(top.front.map((p) => toLocal(p, frame)), top.back.map((p) => toLocal(p, frame)), 0, 2400);
  assert.deepEqual(s.groups.map((g) => g.materialIndex), [0, 1, 2]);
  const v = (i: number) => s.positions.slice(i * 3, i * 3 + 3);
  const centre = toLocal(corners[0].fillet.centre, frame);
  for (const g of s.groups) {
    for (let t = g.start; t < g.start + g.count; t += 3) {
      const [a, b, c] = [v(s.indices[t]), v(s.indices[t + 1]), v(s.indices[t + 2])];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const mid = [(a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3];
      // Front (inside of the bend) faces the centre, back faces away, caps up or down.
      const radial = [mid[0] - centre.x, mid[1] - centre.z];
      const out = n[0] * radial[0] + n[2] * radial[1];
      if (g.materialIndex === 0) assert.ok(out < 0, 'the inside face looks at the centre');
      if (g.materialIndex === 1) assert.ok(out > 0, 'the outside face looks away');
      if (g.materialIndex === 2) assert.ok(Math.abs(n[1]) > 0 && Math.abs(n[0]) < 1e-6 && Math.abs(n[2]) < 1e-6, 'caps lie flat');
    }
  }
  // The top cap is at the wall's height and faces up.
  const tops = s.groups[2];
  const ups = [];
  for (let t = tops.start; t < tops.start + tops.count; t += 3) {
    const [a, b, c] = [v(s.indices[t]), v(s.indices[t + 1]), v(s.indices[t + 2])];
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    ups.push(a[1] === 2400 ? ny > 0 : ny < 0);
  }
  assert.ok(ups.every(Boolean), 'top faces up, bottom faces down');
});

test('a big bend (1 500 mm on 200 mm walls) faces out too: no face turned away, so it is never hollow', () => {
  const big = [planWall('a', 0, 0, 5000, 0, { end: 1500 }), planWall('b', 5000, 0, 5000, 7500, { start: 1500 })].map(
    (w) => ({ ...w, thicknessMM: 200 }) as FloorMapShape
  );
  const c = bendCornersInMm(getWallGraph(big, 'p'), K);
  const b = wallBends(big.map(sceneWall).map(line), c);
  const frame = { centre: { x: 0, y: 0 }, u: { x: 1, y: 0 } };
  const centre = toLocal(c[0].fillet.centre, frame);
  for (const id of ['a', 'b']) {
    const bend = b.get(id)![0];
    const s = bendSurfaces(bend.front.map((p) => toLocal(p, frame)), bend.back.map((p) => toLocal(p, frame)), 0, 2400);
    const v = (i: number) => s.positions.slice(i * 3, i * 3 + 3);
    for (const g of s.groups.filter((gr) => gr.materialIndex < 2)) {
      for (let t = g.start; t < g.start + g.count; t += 3) {
        const [p, q, r] = [v(s.indices[t]), v(s.indices[t + 1]), v(s.indices[t + 2])];
        const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2];
        const wx = r[0] - p[0], wy = r[1] - p[1], wz = r[2] - p[2];
        const nx = uy * wz - uz * wy, nz = ux * wy - uy * wx;
        const radial = [(p[0] + q[0] + r[0]) / 3 - centre.x, (p[2] + q[2] + r[2]) / 3 - centre.z];
        const dot = nx * radial[0] + nz * radial[1];
        if (g.materialIndex === 0) assert.ok(dot < 0, `${id}: the inside face looks at the centre`);
        else assert.ok(dot > 0, `${id}: the outside face looks away`);
      }
    }
  }
});
