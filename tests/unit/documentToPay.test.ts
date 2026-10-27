/**
 * What the customer pays (beslut 27 okt § 5): the homeowner's "Att betala" and the overview's budget tile read
 * one formula, price + moms − ROT. The demo's part invoice is 67 000 + 16 750 − 10 560 = 73 190.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentToPay, documentWithVat, invoiceLeftToPay } from '@/lib/documentToPay';

test('a stored after-ROT amount is what the customer pays', () => {
  assert.equal(documentToPay({ total_amount: 67000, vat_total: 16750, total_rot_deduction: 10560, total_after_rot: 73190 }), 73190);
});

test('without a stored amount: price + moms − ROT, moms 25 % when missing', () => {
  assert.equal(documentToPay({ total_amount: 67000, total_rot_deduction: 10560 }), 73190);
  assert.equal(documentToPay({ total_amount: 1000, vat_total: 60 }), 1060);
  assert.equal(documentWithVat({ total_amount: 3840 }), 4800);
  assert.equal(documentToPay({ total_amount: null }), 0);
});

test('an invoice partly paid leaves the open share of what the customer pays', () => {
  const inv = { total_amount: 67000, vat_total: 16750, total_rot_deduction: 10560, total_after_rot: 73190 };
  assert.equal(invoiceLeftToPay({ ...inv, paid_amount: 0 }), 73190);
  assert.equal(invoiceLeftToPay({ ...inv, paid_amount: 33500 }), 36595);
  assert.equal(invoiceLeftToPay({ ...inv, paid_amount: 67000 }), 0);
  assert.equal(invoiceLeftToPay({ ...inv, paid_amount: 90000 }), 0);
});
