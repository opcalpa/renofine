/**
 * Building parts: a column's outline follows its size (round stays round at
 * any diameter), a half column's flat side lies on the wall (y = 0), and a
 * corner fireplace is cut at 45° on the corner facing the room.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildingOutline } from '@/components/floormap/objectLibrary/grammar/buildingRules';

test('a round column of any diameter is a circle inside its box', () => {
  for (const w of [300, 450, 800]) {
    const pts = buildingOutline({ kind: 'pillar' }, { w, d: w })!;
    for (const p of pts) assert.ok(Math.abs(Math.hypot(p.x - w / 2, p.y - w / 2) - w / 2) < 1e-6);
  }
});

test('a half column stands with its flat side on the wall and reaches its depth', () => {
  const pts = buildingOutline({ kind: 'pillar', half: true }, { w: 600, d: 300 })!;
  assert.equal(Math.min(...pts.map((p) => p.y)), 0);
  assert.ok(Math.abs(Math.max(...pts.map((p) => p.y)) - 300) < 1e-6);
  assert.deepEqual([Math.min(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.x))], [0, 600]);
});

test('a corner fireplace is cut on the front corner, a wall fireplace is the plain box', () => {
  const pts = buildingOutline({ kind: 'fireplace', corner: true }, { w: 900, d: 900 })!;
  assert.equal(pts.length, 5);
  assert.ok(!pts.some((p) => p.x === 900 && p.y === 900), 'the corner facing the room is cut');
  assert.equal(buildingOutline({ kind: 'fireplace' }, { w: 1200, d: 600 }), null);
});

import { pillarFormUpdates, pillarSize, searchFormMetadata, defWithPillarWall } from '@/components/floormap/editor/objects/pillarForm';
import { getUnifiedObjectById } from '@/components/floormap/objectLibrary';
import type { FloorMapShape } from '@/components/floormap/types';

test('pelarens form (dom 8 dec § 5): the quarter sits in the corner, the square is a box', () => {
  const q = buildingOutline({ kind: 'pillar', form: 'quarter' }, { w: 150, d: 150 })!;
  assert.deepEqual(q[0], { x: 0, y: 0 });
  assert.ok(q.every((p) => p.x >= -1e-9 && p.y >= -1e-9 && Math.hypot(p.x, p.y) <= 150 + 1e-6));
  assert.deepEqual(buildingOutline({ kind: 'pillar', form: 'square' }, { w: 300, d: 300 }), [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 300 }, { x: 0, y: 300 }]);
  // The old half-round card still reads as half-round.
  assert.equal(buildingOutline({ kind: 'pillar', half: true }, { w: 600, d: 300 })!.length, buildingOutline({ kind: 'pillar', form: 'half' }, { w: 600, d: 300 })!.length);
});

const pillar = (id: string, w: number, d: number, form?: string): FloorMapShape =>
  ({ id: 'p', type: 'freehand', coordinates: { points: [] }, metadata: { isUnifiedObject: true, unifiedObjectId: id, customWidthMM: w, customDepthMM: d, ...(form ? { form } : {}) } }) as unknown as FloorMapShape;

test('a new form keeps the diameter; the old half-round card becomes Pelare', () => {
  const round = pillarFormUpdates(pillar('structure_pillar', 300, 300), 'half')!;
  assert.deepEqual([round.metadata!.form, round.metadata!.customWidthMM, round.metadata!.customDepthMM], ['half', 300, 150]);
  const quarter = pillarFormUpdates(pillar('structure_pillar', 300, 300), 'quarter')!;
  assert.deepEqual([quarter.metadata!.customWidthMM, quarter.metadata!.customDepthMM], [150, 150]);
  const legacy = pillarFormUpdates(pillar('structure_pillar_half', 600, 300), 'round')!;
  assert.equal(legacy.metadata!.unifiedObjectId, 'structure_pillar');
  assert.deepEqual([legacy.metadata!.customWidthMM, legacy.metadata!.customDepthMM], [600, 600]);
  assert.equal(pillarFormUpdates(pillar('structure_pillar', 300, 300, 'square'), 'square'), null);
  assert.deepEqual(pillarSize('quarter', 400), { width: 200, depth: 200 });
});

test('"halvpelare" puts the card out half-round; a half or quarter catches the wall, a round stands free', () => {
  assert.deepEqual(searchFormMetadata('structure_pillar', 'halvpelare'), { form: 'half', customWidthMM: 300, customDepthMM: 150 });
  assert.equal(searchFormMetadata('structure_pillar', 'pilaster')!.form, 'half');
  assert.equal(searchFormMetadata('structure_pillar', 'pelare'), null);
  assert.equal(searchFormMetadata('structure_fireplace', 'halvrund'), null);
  const def = getUnifiedObjectById('structure_pillar')!;
  assert.equal(defWithPillarWall(pillar('structure_pillar', 300, 150, 'half'), def).wallBehavior.attachesToWall, true);
  assert.equal(defWithPillarWall(pillar('structure_pillar', 300, 300), def).wallBehavior.attachesToWall, false);
});
