/**
 * room-area-stale-efter-geometri-radering (Carl 18 okt: nollställ): when the
 * drawn room is deleted, the measures the drawing wrote leave the rooms row;
 * measures typed by hand stay.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawnRecord, withoutDrawnMeasures } from '@/components/floormap/editor/sync/drawnMeasures';

test('drawn, linked, deleted: area, perimeter and the takeoff are gone', () => {
  const row = { area_sqm: 14.9, perimeter_mm: 15600, takeoff: { floor_sqm: 14.9 }, drawn_openings_sqm: 3.2, width_mm: 3000, ...drawnRecord(14.9, 15600) };
  assert.deepEqual(withoutDrawnMeasures(row), { width_mm: 3000 });
});

test('an area typed by hand after the drawing stays; the drawn perimeter goes', () => {
  const row = { area_sqm: 12, perimeter_mm: 15600, ...drawnRecord(14.9, 15600) };
  assert.deepEqual(withoutDrawnMeasures(row), { area_sqm: 12 });
});

test('a row the drawing never wrote is left as it is', () => {
  assert.equal(withoutDrawnMeasures({ area_sqm: 9.5, perimeter_mm: 12400 }), null);
  assert.equal(withoutDrawnMeasures(null), null);
});
