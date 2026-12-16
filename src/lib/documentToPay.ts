/**
 * What the customer pays for a quote or an invoice: price + moms − ROT.
 *
 * total_after_rot is stored that way since 20261023090000; older rows without
 * it fall back to the same sum, with moms at 25 % when vat_total is missing.
 * Shared by the overview's budget tile and the homeowner's "Att betala".
 */
export interface DocumentAmounts {
  total_amount: number | null;
  vat_total?: number | null;
  total_rot_deduction?: number | null;
  total_after_rot?: number | null;
}

export function documentWithVat(d: DocumentAmounts): number {
  const price = d.total_amount || 0;
  return price + (d.vat_total ?? price * 0.25);
}

export function documentToPay(d: DocumentAmounts): number {
  // 0 is the column's default, not a sum: a draft not yet worked out was shown as 0 kr.
  return d.total_after_rot || documentWithVat(d) - (d.total_rot_deduction || 0);
}

/**
 * Left to pay on an invoice. paid_amount is booked against total_amount (ex moms, before ROT —
 * invoiceService.registerPayment), so the share still open is taken of what the customer pays.
 */
export function invoiceLeftToPay(d: DocumentAmounts & { paid_amount?: number | null }): number {
  const price = d.total_amount || 0;
  const paid = d.paid_amount || 0;
  const openShare = price > 0 ? Math.max(0, 1 - paid / price) : paid > 0 ? 0 : 1;
  return Math.round(documentToPay(d) * openShare * 100) / 100;
}
