/**
 * A document's stored totals (services/quoteService.recalculateQuoteTotals): total_after_rot is what the customer
 * pays, price + VAT − ROT. It used to leave the VAT out: 134 000 ex moms − 21 120 ROT = 112 880 where the
 * customer pays 146 380 (quality round 22–23 okt).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateRotDeduction, recalculateQuoteTotals } from '@/services/quoteService';

test('after ROT is price plus VAT minus ROT, VAT 25 % per line unless the line says otherwise', () => {
  const labour = { total_price: 70400, is_rot_eligible: true, rot_deduction: calculateRotDeduction(70400, true) };
  const material = { total_price: 63600, is_rot_eligible: false, rot_deduction: 0 };
  const t = recalculateQuoteTotals([labour, material]);
  assert.equal(t.total_amount, 134000);
  assert.equal(t.vat_total, 33500);
  assert.equal(t.total_rot_deduction, 26400);
  assert.equal(t.total_after_rot, 134000 + 33500 - 26400);
});

test('omvänd skattskyldighet: a line at 0 % adds no VAT; a stored vat_amount wins over the rate', () => {
  assert.equal(recalculateQuoteTotals([{ total_price: 10000, is_rot_eligible: false, rot_deduction: 0, vat_rate: 0 }]).total_after_rot, 10000);
  assert.equal(recalculateQuoteTotals([{ total_price: 10000, is_rot_eligible: false, rot_deduction: 0, vat_amount: 1200 }]).vat_total, 1200);
});

test('the stored ROT is capped at the household: one person 50 000, two persons 100 000, never the raw sum', () => {
  const labour = { total_price: 400000, is_rot_eligible: true, rot_deduction: calculateRotDeduction(400000, true) };
  assert.equal(recalculateQuoteTotals([labour]).total_rot_deduction, 50000);
  assert.equal(recalculateQuoteTotals([labour]).total_after_rot, 400000 + 100000 - 50000);
  assert.equal(recalculateQuoteTotals([labour], { totalLimit: 100000, personCount: 2 }).total_rot_deduction, 100000);
});
