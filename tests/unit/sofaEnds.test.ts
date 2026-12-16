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
  const pts = outlineOf(sofaPlan(2700, 2300, { left: 'arm', right: 'corner' }));
  assert.deepEqual(pts, [0, 0, 2700, 0, 2700, 2300, 1800, 2300, 1800, 900, 0, 900]);
});

test('Vänd mirrors the form: the corner on the left is the right one turned over', () => {
  const right = sofaSolids(2700, 2300, 850, { left: 'arm', right: 'corner' });
  const left = sofaSolids(2700, 2300, 850, { left: 'corner', right: 'arm' });
  const key = (b: { x: number; y: number; z: number; w: number; d: number; h: number }) => [b.x, b.y, b.z, b.w, b.d, b.h].map((v) => Math.round(v)).join(',');
  const mirrored = right.map((b) => key({ ...b, x: 2700 - b.x - b.w })).sort();
  assert.deepEqual(left.map(key).sort(), mirrored);
});

test('every block stays inside the sofa box', () => {
  for (const ends of [{ left: 'chaise', right: 'arm' }, { left: 'corner', right: 'corner' }, { left: 'none', right: 'chaise' }] as const) {
    for (const b of sofaSolids(2700, 2300, 850, ends)) {
      assert.ok(b.x >= -0.01 && b.y >= -0.01 && b.x + b.w <= 2700.01 && b.y + b.d <= 2300.01 && b.w > 0 && b.d > 0, JSON.stringify({ ends, b }));
    }
  }
});

test('a plain sofa draws as before: arms at both ends are no ends of their own', () => {
  assert.deepEqual(furniturePlan({ kind: 'sofa' }, { w: 2100, d: 900 }, false, { left: 'arm', right: 'arm' }), furniturePlan({ kind: 'sofa' }, { w: 2100, d: 900 }));
});

test('a three-seater with a Schäslong becomes a divansoffa, deeper toward the room with its back where it stood', () => {
  for (const rot of [0, 90]) {
    const s = sofa('furniture_sofa_3', {}, rot);
    const backBefore = objectPlacement(s).center;
    const u = sofaEndsUpdates(s, { left: 'chaise', right: 'arm' }, [s])!;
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
  assert.deepEqual([sofaEndsOf(next).left, sofaEndsOf(next).right], ['corner', 'arm']);
  assert.equal(objectSize(next)!.depth, 2300);
  assert.equal(flipSofaUpdates(sofa('furniture_sofa_3'), []), null);
});
