/** A pendant's length dragged in 3D (Carl 16 dec), and the shades it can have. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropAt, hangsOnCord, shadeBottom } from '@/components/floormap/3d/utils/pendantDrop';
import { lightElevation, lightPlan } from '@/components/floormap/objectLibrary/grammar/lightRules';
import { LAMP_SHADES } from '@/components/floormap/objectLibrary/grammar/types';
import type { SceneObject } from '@/components/floormap/3d/utils/sceneObjects';

test('the shade put 1 500 mm over the floor under a 2 500 ceiling hangs 750 from it (a 250 high shade), in 50 mm steps', () => {
  assert.equal(dropAt(1500, 2500, 250, false), 750);
  assert.equal(dropAt(1520, 2500, 250, false), 750);
  assert.equal(dropAt(1520, 2500, 250, true), 730);
  assert.equal(shadeBottom(2500, 750, 250), 1500);
});

test('never above the ceiling, never nearer the floor than 300', () => {
  assert.equal(dropAt(3000, 2500, 250, false), 0);
  assert.equal(dropAt(0, 2500, 250, false), 1950);
});

test('a pendant and a hanging ceiling lamp have the grip; a plafond, a spot and a wall lamp do not', () => {
  const o = (form: string, lampShade?: string) => ({ spec: { kind: 'light', form }, grammarCtx: { bottomMM: 0, lampShade } }) as unknown as SceneObject;
  assert.deepEqual([o('pendant'), o('ceiling'), o('ceiling', 'plafond'), o('spot'), o('wall')].map(hangsOnCord), [true, true, false, false, false]);
});

test('every shade draws in the wall view inside its box, and a linear one is a bar in the plan', () => {
  for (const lampShade of LAMP_SHADES) {
    const prims = lightElevation({ kind: 'light', form: 'pendant' }, { w: 350, d: 250 }, { bottomMM: 0, lampShade });
    assert.ok(prims.length > 0, lampShade);
    for (const p of prims) {
      if (p.t !== 'poly') continue;
      for (let i = 0; i < p.pts.length; i += 2) assert.ok(p.pts[i] >= -0.01 && p.pts[i] <= 350.01 && p.pts[i + 1] >= -0.01 && p.pts[i + 1] <= 250.01, `${lampShade} utanför`);
    }
  }
  const bar = lightPlan({ kind: 'light', form: 'pendant' }, { w: 1200, d: 120 }, { bottomMM: 0, lampShade: 'linear' });
  assert.equal(bar[0].t, 'rect');
});
