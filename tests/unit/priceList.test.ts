/**
 * Firmans prislista (company-price-list-articles): what a count costs at the
 * firm's price, and how a typed price is read. A line without a price is
 * counted as unpriced, never as 0 kr.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { articleLine, articleSum, indexPrices, parsePrice, priceOf, type PriceItem } from '@/lib/priceListCore';

const item = (kind: PriceItem['kind'], key: string, price: number | null): PriceItem => ({
  id: key,
  kind,
  key,
  title: key,
  unit: 'st',
  unitPriceExVat: price,
  hoursPerUnit: null,
});

test('an object and a work with the same key are different articles', () => {
  const index = indexPrices([item('object', 'floor_sqm', 1), item('work', 'floor_sqm', 300)]);
  assert.equal(priceOf(index, 'work', 'floor_sqm'), 300);
  assert.equal(priceOf(index, 'object', 'floor_sqm'), 1);
  assert.equal(priceOf(index, 'object', 'electrical_outlet_double'), null);
});

test('a line is quantity × price in whole kronor; unpriced lines are counted, not summed as 0', () => {
  const index = indexPrices([item('object', 'outlet', 450), item('work', 'floor_sqm', 312.5), item('object', 'lamp', null)]);
  const lines = [
    articleLine(index, 'object', 'outlet', 3, 'st'),
    articleLine(index, 'work', 'floor_sqm', 10.37, 'm2'),
    articleLine(index, 'object', 'lamp', 2, 'st'),
    articleLine(index, 'object', 'switch', 1, 'st'),
  ];
  assert.equal(lines[0].totalExVat, 1350);
  assert.equal(lines[1].totalExVat, 3241);
  assert.equal(lines[2].totalExVat, null);
  assert.deepEqual(articleSum(lines), { totalExVat: 4591, unpriced: 2 });
});

test('a typed price: spaces, kr and a decimal comma are fine; empty clears it; words are refused', () => {
  assert.equal(parsePrice('450'), 450);
  assert.equal(parsePrice('1 250 kr'), 1250);
  assert.equal(parsePrice('99,50'), 99.5);
  assert.equal(parsePrice('  '), null);
  assert.equal(parsePrice('fyrahundra'), undefined);
  assert.equal(parsePrice('-5'), undefined);
});
