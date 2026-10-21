/**
 * A rounded wall corner (rounded-corners-on-polygons step 2): two walls in an
 * L with 300 mm set on the corner draw their faces as concentric arcs (300 on
 * the inside of the bend, 300 + the thickness outside), and the room inside
 * the loop gets the same 300 mm arc on its floor, so floor and wall meet. A T
 * gets no radius; removing it gives the sharp corner back.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { getWallGraph } from '@/components/floormap/editor/geometry/wallGraph';
import { buildRoomReconcilePatches } from '@/components/floormap/editor/geometry/roomReconciler';
import { wallCornerRadiusMM, withCornerRadius } from '@/components/floormap/editor/geometry/wallCorners';
import { roomLabelAnchor } from '@/components/floormap/editor/geometry/roomLabel';
import { isOnBend, roundPolygon } from '@/components/floormap/editor/geometry/roundedCorners';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
type Radii = { start?: number; end?: number };
const wall = (id: string, x1: number, y1: number, x2: number, y2: number, radii?: Radii) =>
  ({
    id, type: 'wall', planId: 'p', thicknessMM: 100,
    coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K },
    ...(radii ? { metadata: { cornerRadiiMM: radii } } : {}),
  }) as unknown as FloorMapShape;
const mm = (p: { x: number; y: number }) => ({ x: p.x / K, y: p.y / K });
const dist = (p: { x: number; y: number }, c: { x: number; y: number }) => Math.hypot(p.x - c.x, p.y - c.y);
const area = (p: { x: number; y: number }[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;

test('reading and writing a radius on a wall end', () => {
  const w = wall('a', 0, 0, 1000, 0);
  assert.equal(wallCornerRadiusMM(w, 'end'), 0);
  const set = { ...w, metadata: withCornerRadius(w, 'end', 300) } as FloorMapShape;
  assert.equal(wallCornerRadiusMM(set, 'end'), 300);
  assert.equal(wallCornerRadiusMM(set, 'start'), 0);
  const cleared = { ...set, metadata: withCornerRadius(set, 'end', 0) } as FloorMapShape;
  assert.equal(cleared.metadata?.cornerRadiiMM, undefined);
});

test('an L with 300 mm: both faces are arcs round one centre', () => {
  // Corner at (3000, 0): the top wall comes from the left, the right wall goes down.
  const shapes = [wall('top', 0, 0, 3000, 0, { end: 300 }), wall('right', 3000, 0, 3000, 2000, { start: 300 })];
  const graph = getWallGraph(shapes, 'p');
  const f = [...graph.fillets.values()][0];
  assert.ok(f, 'the corner is rounded');
  const c = mm(f.centre);
  // Inside 300 + half of 100 = 350 on the centre line: the centre is 350 in from both centre lines.
  assert.ok(Math.abs(c.x - 2650) < 1e-6 && Math.abs(c.y - 350) < 1e-6, `centre ${c.x},${c.y}`);
  const top = graph.outlines.find((o) => o.wallId === 'top')!.points.map(mm);
  assert.ok(top.length > 4, 'the outline carries an arc');
  const onInside = top.filter((p) => Math.abs(dist(p, c) - 300) < 1e-6);
  const onOutside = top.filter((p) => Math.abs(dist(p, c) - 400) < 1e-6);
  assert.ok(onInside.length >= 4 && onOutside.length >= 4, `${onInside.length} inside, ${onOutside.length} outside`);
  // Nothing of the wall stands outside the outer arc's square any more.
  assert.ok(top.every((p) => p.x <= 3050 + 1e-6 && p.y >= -50 - 1e-6));
});

test('a T gets no radius', () => {
  const shapes = [
    wall('a', 0, 0, 3000, 0, { end: 300 }),
    wall('b', 3000, 0, 3000, 2000, { start: 300 }),
    wall('c', 3000, 0, 6000, 0),
  ];
  assert.equal(getWallGraph(shapes, 'p').fillets.size, 0);
});

test('the room inside the loop gets the same arc on its floor', () => {
  const loop = (r?: number) => [
    wall('top', 0, 0, 3000, 0, r ? { end: r } : undefined),
    wall('right', 3000, 0, 3000, 2000, r ? { start: r } : undefined),
    wall('bottom', 3000, 2000, 0, 2000),
    wall('left', 0, 2000, 0, 0),
  ];
  const roomOf = (shapes: FloorMapShape[]) => {
    const add = buildRoomReconcilePatches(shapes).find((p) => p.op === 'add');
    assert.ok(add && add.op === 'add');
    return add.shape;
  };
  const sharp = roomOf(loop());
  const round = roomOf(loop(300));
  const pts = (round.coordinates as { points: { x: number; y: number }[] }).points.map(mm);
  const f = [...getWallGraph(loop(300), 'p').fillets.values()][0];
  const c = mm(f.centre);
  assert.ok(pts.filter((p) => Math.abs(dist(p, c) - 300) < 1e-6).length >= 8, 'the floor follows the 300 arc');
  // A 300 corner takes (1 − π/4)·300² ≈ 0.019 m² of floor (less the chords of 8 segments per quarter).
  const lost = (sharp.area ?? 0) - (round.area ?? 0);
  assert.ok(lost > 0.015 && lost < 0.025, `lost ${lost} m²`);
  assert.ok(Math.abs(area(pts) / 1e6 - (round.area ?? 0)) < 0.01);
});

test('a rounded corner does not pull the room name towards it (blind review: the name jumped 75 px)', () => {
  const rect = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }];
  const round = roundPolygon(rect, [0, 600, 0, 0]);
  assert.ok(round.filter((_, i) => isOnBend(round, i)).length >= 7, 'the arc points read as bend');
  assert.equal(rect.filter((_, i) => isOnBend(rect, i)).length, 0);
  const a = roomLabelAnchor(round);
  assert.ok(Math.abs(a.x - 2000) < 30 && Math.abs(a.y - 1500) < 30, `anchor ${a.x},${a.y}`);
});
