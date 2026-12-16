/**
 * Modell and Rygg (Carl 16 dec): a family is one card with models (Spotlight: Infälld · Utanpåliggande · Riktbar · Skena;
 * Stol: Stol · Barstol), a bar stool has a footrest, and a chair without a back stays without one as a bar stool.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { ALL_OBJECTS, getUnifiedObjectById } from '@/components/floormap/objectLibrary/catalog';
import { MODEL_FAMILIES, familyOf, isShelfCard, shelfName } from '@/components/floormap/objectLibrary/modelFamilies';
import { furnitureElevation, furniturePlan, furnitureSolids, withChairBack } from '@/components/floormap/objectLibrary/grammar/furnitureRules';
import { lightPlan } from '@/components/floormap/objectLibrary/grammar/lightRules';
import { retypeUpdates } from '@/components/floormap/editor/objects/objectRetype';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const thing = (def: string, meta: Record<string, unknown> = {}) =>
  ({ id: 's', type: 'freehand', coordinates: { points: [] }, metadata: { isUnifiedObject: true, unifiedObjectId: def, placementX: 200, placementY: 200, ...meta } }) as unknown as FloorMapShape;
const name = (_k: string, fallback: string) => fallback;

test('every model is a card in the library, and each card is in at most one family', () => {
  const seen = new Set<string>();
  for (const f of MODEL_FAMILIES) {
    for (const m of f.models) {
      assert.ok(getUnifiedObjectById(m.defId), m.defId);
      assert.ok(!seen.has(m.defId), m.defId);
      seen.add(m.defId);
    }
  }
});

test('browsing shows a family as its first model under the family name; the others only by search', () => {
  const shelf = ALL_OBJECTS.filter(isShelfCard).map((d) => d.id);
  assert.ok(shelf.includes('downlight') && !shelf.includes('spot_track') && !shelf.includes('surface_spot'));
  assert.ok(shelf.includes('furniture_chair') && !shelf.includes('furniture_bar_stool'));
  assert.equal(shelfName(getUnifiedObjectById('downlight')!, name), 'Spotlight');
  assert.equal(familyOf('spot_track')?.id, 'spotlight');
});

test('a bar stool: the seat at 750, a footrest under it, the back above', () => {
  const s = furnitureSolids({ kind: 'chair', seatMM: 750 }, { w: 420, d: 420, h: 1050 })!;
  const seat = s[0];
  assert.equal(seat.z + seat.h, 750);
  assert.ok(s.some((b) => b.z + b.h === 300 && b.h <= 20), 'footrest at 300');
  assert.ok(s.some((b) => b.z === 750 && b.h === 300), 'back from the seat to the top');
});

test('Rygg Utan: no back in plan, wall view or 3D; the seat is the top', () => {
  const spec = withChairBack({ kind: 'chair', seatMM: 750 } as const, { noBack: true });
  assert.equal(furniturePlan(spec, { w: 420, d: 420 }).length, 1);
  const s = furnitureSolids(spec, { w: 420, d: 420, h: 750 })!;
  assert.equal(Math.max(...s.map((b) => b.z + b.h)), 750);
  assert.ok(!s.some((b) => b.z >= 750 - 1 && b.h > 100));
  assert.ok(furnitureElevation(spec, { w: 420, d: 750 }).every((p) => !('y' in p) || p.y >= 0));
});

test('a usual chair keeps its seat and back, and no footrest', () => {
  const s = furnitureSolids({ kind: 'chair' }, { w: 450, d: 450, h: 850 })!;
  assert.equal(s.length, 6);
});

test('Stol utan rygg becomes Barstol utan rygg, as high as its seat; a chair that becomes a table drops Rygg', () => {
  const stool = retypeUpdates(thing('furniture_chair', { chairBack: 'none', elevationHeight: 450 }), getUnifiedObjectById('furniture_bar_stool')!)!;
  assert.equal(stool.metadata?.chairBack, 'none');
  assert.equal(stool.metadata?.elevationHeight, 750);
  const table = retypeUpdates(thing('furniture_chair', { chairBack: 'none' }), getUnifiedObjectById('furniture_dining_table')!)!;
  assert.equal(table.metadata?.chairBack, undefined);
});

test('Utanpåliggande is drawn as a body with a wide lens, not as a recessed trim', () => {
  const ctx = { bottomMM: 2400 };
  const surface = lightPlan({ kind: 'light', form: 'surface' }, { w: 90, d: 90 }, ctx);
  const recessed = lightPlan({ kind: 'light', form: 'downlight' }, { w: 90, d: 90 }, ctx);
  assert.notDeepEqual(surface, recessed);
});
