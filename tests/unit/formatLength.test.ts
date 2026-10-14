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
