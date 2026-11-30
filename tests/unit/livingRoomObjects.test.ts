/**
 * Carl 30 nov: "borde jag kunna ändra till 2-sits soffa? skulle vilja ha sittbänk, fotpall (med plymå), divan, TV,
 * tv-bänk, tavla (abstrakta färger/linjer eller miljö)". Each is in the library under its own words, drawn by the
 * grammar in plan, wall view and 3D inside its own box, and a painting's motif is set on the thing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { furnitureElevation, furniturePlan, furnitureSolids, seatsFor } from '@/components/floormap/objectLibrary/grammar/furnitureRules';
import { ARTWORK, BENCH, DAYBED, OTTOMAN, SOFA_2SEAT, TV, TV_BENCH } from '@/components/floormap/objectLibrary/definitions/furniture';
import { hasFront } from '@/components/floormap/3d/scene/frontTexture';
import type { Prim } from '@/components/floormap/objectLibrary/grammar/types';

test('every new piece is in the library and found by its own words', () => {
  const cases: [typeof BENCH, string[]][] = [
    [SOFA_2SEAT, ['soffa', '2-sits']],
    [BENCH, ['sittbänk', 'bänk']],
    [OTTOMAN, ['fotpall', 'plymå', 'puff']],
    [DAYBED, ['divan']],
    [TV, ['tv']],
    [ARTWORK, ['tavla', 'konst', 'poster']],
    [TV_BENCH, ['tv-bänk']],
  ];
  for (const [def, words] of cases) for (const w of words) assert.ok(def.tags?.includes(w), `${def.id}: ${w}`);
});

test('the two-seater has two seats, from its width', () => {
  assert.equal(seatsFor(SOFA_2SEAT.dimensions.width), 2);
});

test('in 3D the bench, the footstool and the divan are figures inside their box', () => {
  for (const def of [BENCH, OTTOMAN, DAYBED]) {
    const { width: w, depth: d, height: h } = def.dimensions;
    const solids = furnitureSolids(def.grammar!, { w, d, h })!;
    assert.ok(solids.length >= 3, def.id);
    for (const b of solids) {
      assert.ok(b.x >= -0.01 && b.y >= -0.01 && b.z >= -0.01, def.id);
      assert.ok(b.x + b.w <= w + 0.01 && b.y + b.d <= d + 0.01 && b.z + b.h <= h + 0.01, def.id);
    }
  }
});

test('the TV and the painting carry their drawing on their front in 3D, on the wall above the floor', () => {
  assert.ok(hasFront(TV.grammar) && hasFront(ARTWORK.grammar));
  assert.ok(TV.wallBehavior.defaultElevationMM > 0 && ARTWORK.wallBehavior.defaultElevationMM > 0);
});

const colours = (prims: Prim[]) => prims.map((p) => ('fill' in p ? p.fill : undefined)).filter((f): f is string => !!f && f.startsWith('#'));

test('three motifs, each its own picture in a frame', () => {
  const dims = { w: 700, d: 500 };
  const pics = (['abstract', 'lines', 'landscape'] as const).map((m) => colours(furnitureElevation({ kind: 'artwork' }, dims, undefined, false, m)).join(','));
  assert.equal(new Set(pics).size, 3);
  // The frame first, dark; then the passe-partout on paper.
  const [frame, mount] = furnitureElevation({ kind: 'artwork' }, dims);
  assert.equal(frame.t === 'rect' && frame.fill, '#2a2a2a');
  assert.equal(mount.t === 'rect' && mount.fill, 'paper');
  // From above, a painting is a thin outline on the wall.
  assert.equal(furniturePlan({ kind: 'artwork' }, { w: 700, d: 30 }).length, 1);
});

test('the TV is a dark screen in a thin bezel', () => {
  const [bezel, screen] = furnitureElevation({ kind: 'tv' }, { w: 1230, d: 710 });
  assert.equal(bezel.t === 'rect' && bezel.w, 1230);
  assert.ok(screen.t === 'rect' && screen.w < 1230 && screen.fill?.startsWith('#'));
});
