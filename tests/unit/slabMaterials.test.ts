/**
 * One material vocabulary for the worktop and the user's own boxes: a box in
 * marble is drawn with the same veins as a marble worktop, in the same colour,
 * and a worktop can be anything a box can be except a painted board.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planPrims, elevationPrims } from '@/components/floormap/objectLibrary/grammar/rules';
import { SLAB_MATERIALS, slabMaterialColor } from '@/components/floormap/canvas/utils/slabMaterials';
import { WORKTOP_MATERIALS, worktopColor } from '@/components/floormap/elevation/worktops';

const looks = (material: (typeof SLAB_MATERIALS)[number]) =>
  planPrims({ kind: 'box' }, { w: 1800, d: 900 }, { bottomMM: 0, material }).flatMap((p) => (p.t === 'pattern' ? [p.look] : []));

test('a box carries its material look in plan; plain materials carry none', () => {
  assert.deepEqual(looks('marble'), ['veined']);
  assert.deepEqual(looks('stone'), ['speckled']);
  assert.deepEqual(looks('wood'), ['grain']);
  for (const m of ['board', 'laminate', 'steel'] as const) assert.deepEqual(looks(m), []);
});

test('the outline stays first, so a box too small for detail still draws its edge', () => {
  const [first] = elevationPrims({ kind: 'box' }, { w: 600, d: 900 }, { bottomMM: 0, material: 'wood' });
  assert.equal(first.t, 'rect');
});

test('worktop materials are the slab vocabulary less the raw boards (painted, plywood, MDF, chipboard), in the same colours', () => {
  assert.deepEqual(WORKTOP_MATERIALS, SLAB_MATERIALS.filter((m) => !['board', 'plywood', 'mdf', 'chipboard'].includes(m)));
  for (const m of WORKTOP_MATERIALS) assert.equal(worktopColor({ material: m }), slabMaterialColor(m));
  assert.equal(slabMaterialColor('board'), null);
});
