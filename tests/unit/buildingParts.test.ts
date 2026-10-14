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
