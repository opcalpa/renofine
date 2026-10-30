/**
 * F702 (Cowork varv 7): the tiling estimate took the whole wall even when the drawing tiles it
 * to 2 050 mm. With a tile band drawn, tiles take the band and paint the rest; without, as before.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateTaskMultiRoom, workAreaFn, type RecipeRoom } from '@/lib/materialRecipes';

const room = (takeoff?: unknown): RecipeRoom => ({
  dimensions: { area_sqm: 6, perimeter_mm: 10000, drawn_openings_sqm: 2, ...(takeoff ? { takeoff } : {}) },
  ceiling_height_mm: 2500,
});

test('a drawn tile band: tiles on the band, paint on the rest of the net wall', () => {
  const r = room({ tile_sqm: 14.1 });
  assert.equal(workAreaFn('tiling')(r), 14.1);
  assert.equal(workAreaFn('painting')(r), 23 - 14.1);
  assert.equal(estimateTaskMultiRoom({ title: 'Kakla badrummet' }, [r])?.totalAreaSqm, 14.1);
});

test('no band drawn: both take the whole net wall, as before', () => {
  const r = room({ floor_sqm: 6 });
  assert.equal(workAreaFn('tiling')(r), 23);
  assert.equal(workAreaFn('painting')(r), 23);
});

test('F802: a drawn room takes its net wall from the drawing, not perimeter × ceiling', () => {
  const r = room({ wall_net_sqm: 14 });
  assert.equal(workAreaFn('painting')(r), 14);
  assert.equal(workAreaFn('tiling')(r), 14);
});
