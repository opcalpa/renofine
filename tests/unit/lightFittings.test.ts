/**
 * Lights as design objects (plan-ceiling-lamps-cover-fixtures (1)–(2)): every
 * fitting draws at its real size in hairline without fill, whatever height it
 * hangs at (never the dashed overhead box), and a track shows its spots.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planPrims } from '@/components/floormap/objectLibrary/grammar/rules';
import { ELECTRICAL_OBJECTS } from '@/components/floormap/objectLibrary/definitions/electrical';
import type { Prim } from '@/components/floormap/objectLibrary/grammar/types';

const lights = ELECTRICAL_OBJECTS.filter((d) => d.grammar?.kind === 'light');

test('downlight, spot, track, pendant, ceiling, wall lamp and mirror light are all light fittings', () => {
  const ids = lights.map((d) => d.id).sort();
  assert.deepEqual(ids, ['ceiling_lamp', 'downlight', 'mirror_light', 'pendant_lamp', 'spot_track', 'spotlight', 'surface_spot', 'wall_lamp']);
});

test('a downlight is Ø 70–90, not a 400 mm box', () => {
  const dl = lights.find((d) => d.id === 'downlight')!;
  assert.ok(dl.dimensions.width >= 70 && dl.dimensions.width <= 90);
});

test('in plan a fitting is its real size in hairline, unfilled, also at ceiling height', () => {
  for (const def of lights) {
    const { width: w, depth: d } = def.dimensions;
    const prims = planPrims(def.grammar!, { w, d }, { bottomMM: 2400 });
    assert.ok(prims.length > 0, def.id);
    assert.ok(prims.every((p: Prim) => p.line === 'hair'), `${def.id}: hairline only`);
    assert.ok(prims.every((p: Prim) => !('fill' in p) || !p.fill), `${def.id}: no fill`);
    const first = prims[0];
    const extent = first.t === 'circle' ? first.r * 2 : first.t === 'rect' ? first.w : 0;
    assert.ok(Math.abs(extent - Math.min(w, first.t === 'circle' ? d : w)) < 1, `${def.id}: drawn at its real size`);
  }
});

test('a track draws one spot per 400 mm, or as many as set', () => {
  const track = lights.find((d) => d.id === 'spot_track')!;
  const rings = (n?: number) => planPrims(track.grammar!, { w: 1200, d: 60 }, { bottomMM: 2400, spots: n }).filter((p) => p.t === 'circle').length;
  assert.equal(rings(), 3);
  assert.equal(rings(5), 5);
});
