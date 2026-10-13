/**
 * Every material carries the same product record, now with a link: typed
 * without https it still works, text that is no address is dropped.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanPaint, normaliseUrl, paintSpecOf, samePaint } from '@/lib/paintColour';

test('a link typed without a scheme gets https', () => {
  assert.equal(normaliseUrl('byggmax.se/bankskiva'), 'https://byggmax.se/bankskiva');
  assert.equal(normaliseUrl('https://www.stenhuset.se/carrara'), 'https://www.stenhuset.se/carrara');
});

test('text that is no address is not a link', () => {
  assert.equal(normaliseUrl('ring Kalle'), null);
  assert.equal(normaliseUrl('carrara'), null);
  assert.equal(normaliseUrl(''), null);
});

test('a record with only a link is kept, and two links differ', () => {
  assert.deepEqual(paintSpecOf(cleanPaint({ url: 'stenhuset.se' })), { url: 'https://stenhuset.se/' });
  assert.equal(samePaint({ url: 'https://a.se/' }, { url: 'https://b.se/' }), false);
});
