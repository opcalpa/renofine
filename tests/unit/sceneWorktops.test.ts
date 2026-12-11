/**
 * The 3D worktop sits over the same run as the wall view's: one slab per run
 * of base units against a wall, its back at the units' backs, the front
 * overhang out past the fronts, the end overhangs on the side you see them.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sceneWorktops } from '@/components/floormap/3d/utils/sceneWorktops';
import type { SceneObject } from '@/components/floormap/3d/utils/sceneObjects';

const unit = (id: string, centerX: number, centerY: number, extra: Partial<SceneObject> = {}): SceneObject => ({
  id, centerX, centerY, width: 600, depth: 600, height: 870, bottom: 0, rotationDeg: 0,
  color: null, surface: 'tone', footprint: null, spec: { kind: 'cabinet' }, wallId: 'w', ...extra,
});

test('three units in a row against one wall: one slab over all of them, fronts facing +y', () => {
  const [w, ...rest] = sceneWorktops([unit('a', 300, 300), unit('b', 900, 300), unit('c', 1500, 300)]);
  assert.equal(rest.length, 0);
  assert.deepEqual(w.ids, ['a', 'b', 'c']);
  assert.equal(Math.round(w.length), 1800);
  assert.equal(w.depth, 620);
  assert.equal(Math.round(w.centerX), 900);
  // Back at y = 0 (the units' backs), 620 deep → centre at 310.
  assert.equal(Math.round(w.centerY), 310);
  assert.equal(w.bottom, 870);
});

test('end overhangs: left is the low end as you face the fronts', () => {
  const [w] = sceneWorktops([unit('a', 300, 300, { worktop: { overhangLeftMM: 100 } }), unit('b', 900, 300)]);
  assert.equal(Math.round(w.length), 1300);
  assert.equal(Math.round(w.centerX), 550);
});

test('turned 180°: the run faces −y and its front overhang goes that way', () => {
  const [w] = sceneWorktops([unit('a', 300, 0, { rotationDeg: 180 }), unit('b', 900, 0, { rotationDeg: 180 })]);
  // Backs at y = 300, depth 620 out towards −y → centre at 300 − 310.
  assert.equal(Math.round(w.centerY), -10);
});

test('different walls never share a slab; wall cabinets get none', () => {
  const ws = sceneWorktops([
    unit('a', 300, 300),
    unit('b', 900, 300, { wallId: 'other' }),
    unit('up', 300, 300, { bottom: 1400, height: 700 }),
  ]);
  assert.deepEqual(ws.map((w) => w.ids), [['a'], ['b']]);
});


/** Rounded, each line from its lower end, so direction does not matter. */
const hiddenAt = (w: { hidden: [number, number, number, number][] }) =>
  w.hidden.map((l) => {
    const [x1, y1, x2, y2] = l.map(Math.round);
    return x1 < x2 || (x1 === x2 && y1 <= y2) ? [x1, y1, x2, y2] : [x2, y2, x1, y1];
  });

test('the units under the slab are hidden lines: the joints and the fronts under the overhang', () => {
  const [w] = sceneWorktops([unit('a', 300, 300), unit('b', 900, 300)]);
  // Slab: 1 200 × 620, centre (600, 310). The joint at x = 0 from the back (−310) to the fronts (290);
  // the fronts from end to end (they lie on the slab's ends, not its outline).
  assert.deepEqual(hiddenAt(w).sort(), [[-600, 290, 0, 290], [0, 290, 600, 290], [0, -310, 0, 290]].sort());
});

test('sinks and hobs over a slab are its cut-outs; one elsewhere is not', () => {
  const sink = unit('s', 300, 400, { spec: { kind: 'sink' }, width: 500, bottom: 870, height: 200, wallId: undefined });
  const hob = unit('h', 3000, 300, { spec: { kind: 'hob' }, bottom: 870, height: 10, wallId: undefined });
  const [w] = sceneWorktops([unit('a', 300, 300), unit('b', 900, 300), sink, hob]);
  // Measured c/c from the slab's left end as you face the fronts (Cowork F113).
  assert.deepEqual(
    w.cutouts.map(({ kind, widthMM, fromLeftMM }) => ({ kind, widthMM, fromLeftMM })),
    [{ kind: 'sink', widthMM: 500, fromLeftMM: 300 }]
  );
  // Which sink, and where from the back edge: what the slab is cut for and the 3D bowls are set in (D4).
  assert.equal(w.cutouts[0].id, 's');
  assert.equal(w.cutouts[0].fromBackMM, 400);
});

test('two rows back to back are one island slab over both', () => {
  const ws = sceneWorktops([
    unit('a', 300, 900, { wallId: undefined }),
    unit('b', 900, 900, { wallId: undefined }),
    unit('c', 300, 300, { wallId: undefined, rotationDeg: 180 }),
    unit('d', 900, 300, { wallId: undefined, rotationDeg: 180 }),
  ]);
  assert.equal(ws.length, 1);
  assert.deepEqual([...ws[0].ids].sort(), ['a', 'b', 'c', 'd']);
  // 600 + 600 deep units, 20 overhang on each front.
  assert.equal(Math.round(ws[0].depth), 1240);
  assert.equal(Math.round(ws[0].length), 1200);
  assert.equal(ws[0].canBar, false);
});

test('a free row alone can have a bar at its back', () => {
  const [w] = sceneWorktops([unit('a', 300, 900, { wallId: undefined, worktop: { overhangBackMM: 300 } }), unit('b', 900, 900, { wallId: undefined })]);
  assert.equal(w.canBar, true);
  assert.equal(Math.round(w.depth), 920);
});

test('two rows meeting at a corner are one worktop in two pieces that meet at a joint', () => {
  // Along the top wall (fronts +y), from the corner at x = 0; down the left wall (fronts +x), starting under the first.
  const top = [unit('t1', 300, 300, { wallId: 'top' }), unit('t2', 900, 300, { wallId: 'top' })];
  const left = [
    unit('l1', 300, 900, { wallId: 'left', rotationDeg: 270 }),
    unit('l2', 300, 1500, { wallId: 'left', rotationDeg: 270 }),
  ];
  const ws = sceneWorktops([...top, ...left]);
  assert.equal(ws.length, 2);
  assert.deepEqual([...ws[0].groupIds].sort(), ['l1', 'l2', 't1', 't2']);
  const along = ws.find((w) => w.ids.includes('t1'))!;
  const down = ws.find((w) => w.ids.includes('l1'))!;
  // The top piece runs through the corner; the other is cut back to its front edge (y = 620).
  assert.equal(Math.round(along.length), 1200);
  assert.equal(Math.round(down.length), 1200 - 20);
  assert.equal(Math.round(down.centerY - down.length / 2), 620);
});

test('the cut list: each piece with its cut-outs, a splashback per piece on a wall, running metres', async () => {
  const { worktopCutList } = await import('@/components/floormap/3d/utils/sceneWorktops');
  const spec = { material: 'stone' as const, splashbackMM: 150 };
  const top = [unit('t1', 300, 300, { wallId: 'top', worktop: spec }), unit('t2', 900, 300, { wallId: 'top' })];
  const left = [unit('l1', 300, 900, { wallId: 'left', rotationDeg: 270 }), unit('l2', 300, 1500, { wallId: 'left', rotationDeg: 270 })];
  const sink = unit('s', 900, 300, { spec: { kind: 'sink' }, width: 500, bottom: 870, height: 200, wallId: undefined });
  const list = worktopCutList(sceneWorktops([...top, ...left, sink]));
  assert.deepEqual(list.pieces.map((p) => [p.lengthMM, p.depthMM, p.cutouts.length]).sort(), [[1180, 620, 0], [1200, 620, 1]]);
  assert.deepEqual(list.splashbacks.map((s) => s.lengthMM).sort(), [1180, 1200]);
  assert.equal(list.thicknessMM, 20);
  assert.equal(list.totalLengthMM, 2380);
});

test('"Dela här": a piece offers its cabinet ends as joints, never its own ends', async () => {
  const { splitWorktopAt } = await import('@/components/floormap/3d/utils/sceneWorktops');
  const [w] = sceneWorktops([unit('a', 300, 300), unit('b', 900, 300), unit('c', 1500, 300)]);
  assert.deepEqual(w.joints.map((j) => j.fromLeftMM), [600, 1200]);
  // A click at 1 000 from the left lands on the nearest cabinet end, 1 200.
  assert.deepEqual(splitWorktopAt(w, 1000), [{ afterId: 'b', leftIds: ['a', 'b'], rightIds: ['c'] }]);
});

test('split, then join: two pieces with no overhang at the joint, then one top with both far ends', async () => {
  const { piecesAtJoints, joinWorktops } = await import('@/components/floormap/3d/utils/sceneWorktops');
  // What worktop.split leaves: the joint on b, no right overhang on the left piece, no left overhang on the right.
  const pieces = sceneWorktops([
    unit('a', 300, 300, { worktop: { overhangLeftMM: 50, overhangRightMM: 0, material: 'stone' } }),
    unit('b', 900, 300, { worktop: { overhangLeftMM: 50, overhangRightMM: 0, material: 'stone', jointAfter: true } }),
    unit('c', 1500, 300, { worktop: { overhangLeftMM: 0, overhangRightMM: 30, material: 'oak' } }),
  ]);
  assert.deepEqual(pieces.map((p) => [p.ids, Math.round(p.length)]), [[['a', 'b'], 1250], [['c'], 630]]);
  assert.equal(pieces[1].spec?.material, 'oak');
  assert.deepEqual(piecesAtJoints(pieces, pieces[0]), [pieces[1]]);
  assert.deepEqual(piecesAtJoints(pieces, pieces[1]), [pieces[0]]);
  // Either way round: the row's left piece's description, the right piece's far end.
  const expected = [{ afterId: 'b', ids: ['a', 'b', 'c'], spec: { overhangLeftMM: 50, overhangRightMM: 30, material: 'stone' } }];
  assert.deepEqual(joinWorktops(pieces[0], pieces[1]), expected);
  assert.deepEqual(joinWorktops(pieces[1], pieces[0]), expected);
});

test('a row on another wall, the same way round, is never joined to a piece that ends at a joint', async () => {
  const { piecesAtJoints } = await import('@/components/floormap/3d/utils/sceneWorktops');
  const ws = sceneWorktops([
    unit('a', 300, 300, { worktop: { jointAfter: true } }),
    unit('far', 900, 3000, { wallId: 'other' }),
  ]);
  assert.deepEqual(piecesAtJoints(ws, ws[0]), []);
});

const island = (extra: Record<string, Partial<SceneObject>> = {}) => [
  unit('a', 300, 300, { wallId: undefined, ...extra.a }),
  unit('b', 900, 300, { wallId: undefined, ...extra.b }),
  unit('c', 1500, 300, { wallId: undefined, ...extra.c }),
  unit('d', 300, -300, { wallId: undefined, rotationDeg: 180, ...extra.d }),
  unit('e', 900, -300, { wallId: undefined, rotationDeg: 180, ...extra.e }),
  unit('f', 1500, -300, { wallId: undefined, rotationDeg: 180, ...extra.f }),
];

test('an island is cut through both rows at once, at the back row\'s matching cabinet end', () => {
  const [w, ...rest] = sceneWorktops(island());
  assert.equal(rest.length, 0);
  const at600 = w.joints.find((j) => j.fromLeftMM === 600)!;
  // The back row faces the other way: the cabinet whose own right end is at x = 600 is e (x 600..1200, seen from behind).
  assert.deepEqual(
    at600.cuts.map((c) => c.afterId).sort(),
    ['a', 'e']
  );
});

test('an island where the back row has no cabinet end there offers no cut there', () => {
  const ws = sceneWorktops([
    unit('a', 300, 300, { wallId: undefined }),
    unit('b', 900, 300, { wallId: undefined }),
    unit('d', 600, -300, { wallId: undefined, rotationDeg: 180, width: 1200 }),
  ]);
  assert.equal(ws.length, 1);
  assert.deepEqual(ws[0].joints, []);
});

test('an island cut and joined: two island pieces, then one again', async () => {
  const { joinWorktops } = await import('@/components/floormap/3d/utils/sceneWorktops');
  // What worktop.split writes for the cut at 600: joints on a and e.
  const pieces = sceneWorktops(island({ a: { worktop: { jointAfter: true } }, e: { worktop: { jointAfter: true } } }));
  assert.deepEqual(pieces.map((p) => Math.round(p.length)).sort((x, y) => x - y), [600, 1200]);
  const parts = joinWorktops(pieces[0], pieces[1])!;
  assert.deepEqual(parts.map((p) => p.afterId).sort(), ['a', 'e']);
  assert.deepEqual(parts.flatMap((p) => p.ids).sort(), ['a', 'b', 'c', 'd', 'e', 'f']);
});
