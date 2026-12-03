/**
 * Möbelvyn (beslut 2 dec): 3D shows one möbel alone. What is hidden is gone for drawing and snapping alike; a
 * selection offers "Visa bara möbeln" for a whole möbel and "Bygg vidare på bara de här" for loose things.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sceneShapes, isolateOffer } from '@/components/floormap/3d/isolate';
import type { FloorMapShape } from '@/components/floormap/types';

const obj = (id: string, extra: Partial<FloorMapShape> = {}): FloorMapShape =>
  ({ id, type: 'freehand', coordinates: { points: [] }, metadata: { isUnifiedObject: true, unifiedObjectId: 'custom_box' }, ...extra }) as unknown as FloorMapShape;
const wall = (id: string): FloorMapShape => ({ id, type: 'wall', coordinates: { x1: 0, y1: 0, x2: 1, y2: 0 } }) as unknown as FloorMapShape;

test('sceneShapes: everything when nothing is alone; the möbel and the walls its parts hang on when one is', () => {
  const shapes = [wall('w1'), wall('w2'), obj('a', { groupId: 'g' }), obj('b', { groupId: 'g', wallRelative: { wallId: 'w2' } as FloorMapShape['wallRelative'] }), obj('c')];
  assert.equal(sceneShapes(shapes, null).length, 5);
  assert.deepEqual(sceneShapes(shapes, 'g').map((s) => s.id).sort(), ['a', 'b', 'w2']);
});

test('isolateOffer: a whole möbel or a part of it, loose things, and nothing for part of a möbel mixed with a wall', () => {
  const a = obj('a', { groupId: 'g' }), b = obj('b', { groupId: 'g' }), c = obj('c'), d = obj('d');
  const shapes = [a, b, c, d, wall('w')];
  assert.equal(isolateOffer([a, b], shapes), 'möbel');
  assert.equal(isolateOffer([c, d], shapes), 'loose');
  assert.equal(isolateOffer([c], shapes), 'loose');
  assert.equal(isolateOffer([a], shapes), 'möbel');
  assert.equal(isolateOffer([c, wall('w')], shapes), null);
  assert.equal(isolateOffer([], shapes), null);
});

test('isolateOffer: parts of two möbler, or a part and a loose board, offer nothing (grouping would break a möbel up)', () => {
  const a = obj('a', { groupId: 'g' }), b = obj('b', { groupId: 'h' }), c = obj('c');
  const shapes = [a, b, c];
  assert.equal(isolateOffer([a, b], shapes), null);
  assert.equal(isolateOffer([a, c], shapes), null);
});

test('isCommitting: true while a command writes, false when Ångra brings a shape back', async () => {
  const { useFloorMapStore } = await import('@/components/floormap/store');
  const { commit, isCommitting, undo, resetHistory } = await import('@/components/floormap/editor/core/executor');
  resetHistory();
  useFloorMapStore.setState({ shapes: [] });
  const seen: boolean[] = [];
  const stop = useFloorMapStore.subscribe(() => seen.push(isCommitting()));
  commit('Lägg till', [{ op: 'add', shape: obj('x') }]);
  commit('Ta bort', [{ op: 'remove', shape: obj('x') }]);
  seen.length = 0;
  undo();
  stop();
  assert.ok(seen.length > 0);
  assert.ok(seen.every((v) => v === false));
  assert.equal(isCommitting(), false);
});
