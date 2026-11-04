/**
 * A floor's "Vad händer" after its material changes (blind review 4 nov): an existing floor
 * swapped for another material is a new floor, never "betong, befintligt, slipas".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stateAfterMaterialChange } from '@/components/floormap/utils/floorLegend';

test('parkett that was to be sanded, changed to betong: a new floor', () => {
  assert.equal(stateAfterMaterialChange('parkett', 'betong', 'refinish'), 'new');
});

test('a kept floor swapped for another material: a new floor', () => {
  assert.equal(stateAfterMaterialChange('klinker', 'parkett', 'keep'), 'new');
});

test('the first material named describes the floor that is there: the state stays', () => {
  assert.equal(stateAfterMaterialChange(null, 'parkett', 'refinish'), undefined);
});

test('a state chosen for a new floor stays when the material changes', () => {
  assert.equal(stateAfterMaterialChange('parkett', 'ek', 'newMatching'), undefined);
  assert.equal(stateAfterMaterialChange('parkett', 'ek', 'new'), undefined);
});

test('no state, the same material, or the material taken away: nothing changes', () => {
  assert.equal(stateAfterMaterialChange('parkett', 'betong', null), undefined);
  assert.equal(stateAfterMaterialChange('parkett', 'parkett', 'refinish'), undefined);
  assert.equal(stateAfterMaterialChange('parkett', null, 'refinish'), undefined);
});
