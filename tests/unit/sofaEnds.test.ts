/** sofa-ends-and-corner (Carl 16 dec): each end of a sofa chosen for itself, the back kept, Vänd swaps the ends. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { sofaPlan, sofaSolids } from '@/components/floormap/objectLibrary/grammar/sofaRules';
import { furniturePlan } from '@/components/floormap/objectLibrary/grammar/furnitureRules';
import { flipSofaUpdates, sofaEndsOf, sofaEndsUpdates } from '@/components/floormap/editor/objects/sofaEnds';
import { objectSize } from '@/components/floormap/editor/objects/objectSize';
import { objectPlacement } from '@/components/floormap/editor/objects/objectModel';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const sofa = (def: string, meta: Record<string, unknown> = {}, rotation = 0) =>
  ({ id: 's', type: 'freehand', coordinates: { points: [] }, rotation, metadata: { isUnifiedObject: true, unifiedObjectId: def, placementX: 2000 * K, placementY: 2000 * K, rotation, ...meta } }) as unknown as FloorMapShape;

const outlineOf = (prims: ReturnType<typeof sofaPlan>) => (prims[0] as { pts: number[] }).pts;

test('a corner on the right: the outline is an L, open in front of the straight part', () => {
  const pts = outlineOf(sofaPlan(2700, 2300, { left: 'straight', right: 'corner' }));
  assert.deepEqual(pts, [0, 0, 2700, 0, 2700, 2300, 1800, 2300, 1800, 900, 0, 900]);
});

test('Vänd mirrors the form: the corner on the left is the right one turned over', () => {
  const right = sofaSolids(2700, 2300, 850, { left: 'straight', right: 'corner' });
  const left = sofaSolids(2700, 2300, 850, { left: 'corner', right: 'straight' });
  const key = (b: { x: number; y: number; z: number; w: number; d: number; h: number }) => [b.x, b.y, b.z, b.w, b.d, b.h].map((v) => Math.round(v)).join(',');
  const mirrored = right.map((b) => key({ ...b, x: 2700 - b.x - b.w })).sort();
  assert.deepEqual(left.map(key).sort(), mirrored);
});

test('every block stays inside the sofa box', () => {
  for (const ends of [{ left: 'chaise', right: 'straight' }, { left: 'corner', right: 'corner', leftArm: false, rightArm: false }, { left: 'straight', right: 'chaise', leftArm: false }] as const) {
    for (const b of sofaSolids(2700, 2300, 850, ends)) {
      assert.ok(b.x >= -0.01 && b.y >= -0.01 && b.x + b.w <= 2700.01 && b.y + b.d <= 2300.01 && b.w > 0 && b.d > 0, JSON.stringify({ ends, b }));
    }
  }
});

test('a plain sofa draws as before: arms at both ends are no ends of their own', () => {
  assert.deepEqual(furniturePlan({ kind: 'sofa' }, { w: 2100, d: 900 }, false, { left: 'straight', right: 'straight' }), furniturePlan({ kind: 'sofa' }, { w: 2100, d: 900 }));
});

test('a three-seater with a Schäslong becomes a divansoffa, deeper toward the room with its back where it stood', () => {
  for (const rot of [0, 90]) {
    const s = sofa('furniture_sofa_3', {}, rot);
    const backBefore = objectPlacement(s).center;
    const u = sofaEndsUpdates(s, { left: 'chaise', right: 'straight' }, [s])!;
    const next = { ...s, ...u, metadata: { ...s.metadata, ...u.metadata } } as FloorMapShape;
    assert.equal(objectSize(next)!.depth, 1600);
    const c = objectPlacement(next).center;
    // Its back edge: the centre less half the depth, toward local −y.
    const rad = (rot * Math.PI) / 180;
    const backAt = (p: { x: number; y: number }, depth: number) => ({ x: p.x + Math.sin(rad) * (depth / 2) * K, y: p.y - Math.cos(rad) * (depth / 2) * K });
    const was = backAt(backBefore, 900);
    const now = backAt(c, 1600);
    assert.ok(Math.hypot(was.x - now.x, was.y - now.y) < 0.01, `ryggen flyttade sig vid ${rot}°`);
    assert.deepEqual(sofaEndsOf(next).left, 'chaise');
  }
});

test('Vänd (F) puts the corner on the other end; a plain sofa has nothing to turn', () => {
  const s = sofa('furniture_sofa_corner');
  const u = flipSofaUpdates(s, [s])!;
  const next = { ...s, ...u, metadata: { ...s.metadata, ...u.metadata } } as FloorMapShape;
  assert.deepEqual([sofaEndsOf(next).left, sofaEndsOf(next).right], ['corner', 'straight']);
  assert.equal(objectSize(next)!.depth, 2300);
  assert.equal(flipSofaUpdates(sofa('furniture_sofa_3'), []), null);
});

test('a corner without armrests (Carl 16 dec: "bara hörn med ryggstöd"): no armrest block, the back runs to the front edge', () => {
  const with_ = sofaSolids(2700, 2300, 850, { left: 'straight', right: 'corner' });
  const without = sofaSolids(2700, 2300, 850, { left: 'straight', right: 'corner', leftArm: false, rightArm: false });
  const armTop = Math.round(850 * 0.72);
  const arms = (bs: typeof with_) => bs.filter((b) => Math.round(b.z + b.h) === armTop).length;
  assert.equal(arms(with_), 2);
  assert.equal(arms(without), 0);
  const cornerBack = without.find((b) => Math.round(b.x + b.w) === 2700 && Math.round(b.z + b.h) === 850 && b.d > 1000)!;
  assert.equal(Math.round(cornerBack.y + cornerBack.d), 2300);
});

test('an older stored end still reads: arm = straight with its armrest, none = straight without', async () => {
  const { sofaFromMeta } = await import('@/components/floormap/objectLibrary/grammar/sofaRules');
  assert.deepEqual(sofaFromMeta({ left: 'none', right: 'arm' }), { left: 'straight', right: 'straight', leftArm: false, rightArm: true, leftMM: undefined, rightMM: undefined, bodyMM: undefined });
});

test('Spegla across a corner sofa turns its ends, as Vänd does, in one step (blind review 17 dec)', async () => {
  const { execute } = await import('@/components/floormap/editor/core/commands');
  const { resetHistory, getShapes, undo } = await import('@/components/floormap/editor/core/executor');
  const corner = sofa('furniture_sofa_3', { sofa: { left: 'straight', right: 'corner' } });
  useFloorMapStore.setState({ shapes: [corner] });
  resetHistory();
  execute('selection.mirror', { ids: ['s'], direction: 'vertical' });
  assert.deepEqual(sofaEndsOf(getShapes()[0]).right, 'corner', 'mirrored front to back, its ends stay');
  undo();
  execute('selection.mirror', { ids: ['s'], direction: 'horizontal' });
  const ends = sofaEndsOf(getShapes()[0]);
  assert.equal(ends.left, 'corner');
  assert.equal(ends.right, 'straight');
  undo();
  assert.equal(sofaEndsOf(getShapes()[0]).right, 'corner', 'one Ångra takes it back');
});
