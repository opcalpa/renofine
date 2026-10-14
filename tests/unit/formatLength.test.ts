import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLength } from '../../src/components/floormap/utils/units';

test('imperial lengths round to whole inches before splitting into feet', () => {
  assert.equal(formatLength(600, 'imperial'), `2 ft`);
  assert.equal(formatLength(1200, 'imperial'), `3' 11"`);
  assert.equal(formatLength(5000, 'imperial'), `16' 5"`);
  assert.equal(formatLength(304.8, 'imperial'), '1 ft');
  assert.equal(formatLength(250, 'imperial'), '9.8 in');
});

test('metric lengths use the app language’s decimal sign (C-F06)', () => {
  // The unit-test i18n stub speaks Swedish.
  assert.equal(formatLength(3450, 'metric'), '3,45 m');
  assert.equal(formatLength(455, 'metric'), '45,5 cm');
});

test('an area reads with one decimal and a comma: 4,4 m²', async () => {
  const { formatSqm } = await import('../../src/components/floormap/utils/units');
  assert.equal(formatSqm(4.4), '4,4 m²');
  assert.equal(formatSqm(20), '20,0 m²');
});
