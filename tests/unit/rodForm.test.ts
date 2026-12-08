/**
 * Stav (domen 8 dec § 5): the trade's word per form and size, the section per form, the search word sets the form,
 * and the cut list names a stav as the shop sells it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rodLine, rodSearchMetadata, rodSection, rodSizeFor, rodTradeName } from '@/components/floormap/editor/objects/rodForm';

const fb = (_k: string, f: string) => f;

test('the trade word: Regel from 45 mm, else Ribba; a metal angle is a profile', () => {
  assert.equal(rodTradeName('square', 45, 45, null).fallback, 'Regel');
  assert.equal(rodTradeName('square', 22, 45, null).fallback, 'Ribba');
  assert.equal(rodTradeName('quarter', 15, 15, null).fallback, 'Kvartsstav');
  assert.equal(rodTradeName('angle', 30, 30, 'wood').fallback, 'Vinkellist');
  assert.equal(rodTradeName('angle', 30, 30, 'steel').fallback, 'Vinkelprofil');
  assert.equal(rodLine('square', 45, 45, 2100, null, fb), 'Regel 45 × 45 · 2\u00a0100 mm');
  assert.equal(rodLine('round', 28, 28, 900, null, fb), 'Rundstav Ø 28 · 900 mm');
});

test('a section fits its box, and changing form keeps the across measure', () => {
  for (const form of ['square', 'round', 'half', 'quarter', 'tube', 'angle'] as const) {
    const { outer } = rodSection(form, 40, 20);
    for (const p of outer) {
      assert.ok(Math.abs(p.a) <= 20 + 1e-9 && Math.abs(p.b) <= 10 + 1e-9, `${form} ${p.a},${p.b}`);
    }
  }
  assert.ok(rodSection('tube', 25, 25).hole);
  assert.deepEqual(rodSizeFor('round', 45, 95), { across: 45, up: 45 });
  assert.deepEqual(rodSizeFor('half', 18, 18), { across: 18, up: 9 });
});

test('the search word sets the form and the size the shop sells it in', () => {
  assert.deepEqual(rodSearchMetadata('kvartsstav'), { form: 'quarter', customDepthMM: 15, elevationHeight: 15 });
  assert.deepEqual(rodSearchMetadata('halvrundlist'), { form: 'half', customDepthMM: 18, elevationHeight: 9 });
  assert.equal(rodSearchMetadata('regel'), null);
  assert.equal(rodSearchMetadata('stav'), null);
});
