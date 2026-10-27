/**
 * Takhöjd, one truth (beslut 27 okt § 9c): a drawn room's ceiling is its walls' height, read-only
 * in the room form; a room that is not drawn keeps the height typed on it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawnRecord, roomCeiling, withoutDrawnMeasures } from '@/components/floormap/editor/sync/drawnMeasures';

test('drawn: the walls win over a height typed on the row', () => {
  const dims = { area_sqm: 14.9, ...drawnRecord(14.9, 15600), drawn_ceiling_mm: 2400 };
  assert.deepEqual(roomCeiling(dims, 2600), { mm: 2400, fromWalls: true });
});

test('not drawn: the typed height, editable', () => {
  assert.deepEqual(roomCeiling({ area_sqm: 9 }, 2600), { mm: 2600, fromWalls: false });
  assert.deepEqual(roomCeiling(null, null), { mm: 2400, fromWalls: false });
});

test('the drawn room deleted: the typed height comes back', () => {
  const dims = { area_sqm: 14.9, ...drawnRecord(14.9, 15600), drawn_ceiling_mm: 2400 };
  assert.deepEqual(roomCeiling(withoutDrawnMeasures(dims), 2600), { mm: 2600, fromWalls: false });
});

test('drawn but the walls never gave a height: the typed one', () => {
  assert.deepEqual(roomCeiling({ ...drawnRecord(10, 13000) }, 2500), { mm: 2500, fromWalls: false });
});
