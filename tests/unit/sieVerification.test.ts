/**
 * SIE4 (nattsvep): a verification is written only when it is known and adds up. A missing VAT breakdown is read
 * from the totals (12 % stays 12 %), a VAT no rate explains is refused, and every written verification sums to 0.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { invoiceVerificationRows } from '@/services/sieExportService';

const sum = (rows: { amount: number }[]) => Math.round(rows.reduce((s, r) => s + r.amount * 100, 0));

test('no breakdown, 12 % VAT: booked on the 12 % account, not 2610, and it balances', () => {
  const v = invoiceVerificationRows({ totalAmount: 10000, vatTotal: 1200, totalRotDeduction: 0, reverseCharge: false, vatBreakdown: [] });
  assert.ok('rows' in v);
  assert.deepEqual(v.rates, [12]);
  assert.ok(v.rows.some((r) => r.account === '2620' && r.amount === -1200));
  assert.equal(sum(v.rows), 0);
});

test('a VAT no single rate explains is refused, never guessed', () => {
  assert.deepEqual(invoiceVerificationRows({ totalAmount: 10000, vatTotal: 1777, totalRotDeduction: 0, reverseCharge: false, vatBreakdown: [] }), { reason: 'unknownVat' });
});

test('a breakdown that does not add up to the totals is refused', () => {
  const v = invoiceVerificationRows({ totalAmount: 10000, vatTotal: 2500, totalRotDeduction: 0, reverseCharge: false, vatBreakdown: [{ rate: 25, net: 9000, vat: 2250 }] });
  assert.deepEqual(v, { reason: 'unbalanced' });
});

test('with ROT and reverse charge at 0 %: balances, no VAT row', () => {
  const v = invoiceVerificationRows({ totalAmount: 20000, vatTotal: 5000, totalRotDeduction: 7500, reverseCharge: false, vatBreakdown: [] });
  assert.ok('rows' in v && sum(v.rows) === 0);
  const rc = invoiceVerificationRows({ totalAmount: 20000, vatTotal: 0, totalRotDeduction: 0, reverseCharge: true, vatBreakdown: [] });
  assert.ok('rows' in rc && rc.rates.length === 0 && sum(rc.rows) === 0);
});
