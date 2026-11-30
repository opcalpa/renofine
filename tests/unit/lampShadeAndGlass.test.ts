/**
 * Carl 30 nov: "ifall jag ritar ut taklampor, ska det finnas olika typiska modeller och för pendlar" and an inner
 * window "med armerat glas mellan hall och kök": the shade is set on the lamp and drawn by its own outline, the glass
 * is set on the window.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightElevation } from '@/components/floormap/objectLibrary/grammar/lightRules';
import { LAMP_SHADES } from '@/components/floormap/objectLibrary/grammar/types';
import { windowGlassOf } from '@/components/floormap/editor/geometry/openingGeometry';
import type { GrammarContext } from '@/components/floormap/objectLibrary/grammar/rules';

test('every shade draws its own outline on the wall view', () => {
  const outlines = LAMP_SHADES.map((lampShade) =>
    JSON.stringify(lightElevation({ kind: 'light', form: 'pendant' }, { w: 400, d: 300 }, { lampShade } as GrammarContext).at(-1)),
  );
  assert.equal(new Set(outlines).size, LAMP_SHADES.length);
});

test('a plafond sits flat under the ceiling: one disc, no cord', () => {
  const prims = lightElevation({ kind: 'light', form: 'ceiling' }, { w: 350, d: 150 }, { lampShade: 'plafond' } as GrammarContext);
  assert.equal(prims.length, 1);
  assert.equal(prims[0].t === 'rect' && prims[0].y, 0);
});

test('a window is clear unless set wired or frosted', () => {
  assert.equal(windowGlassOf(undefined), 'clear');
  assert.equal(windowGlassOf({ glass: 'wired' }), 'wired');
  assert.equal(windowGlassOf({ glass: 'frosted' }), 'frosted');
  assert.equal(windowGlassOf({ glass: 'bulletproof' }), 'clear');
});
