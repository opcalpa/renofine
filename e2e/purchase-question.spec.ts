/**
 * Which ONE question a purchase row asks in the import review (2D.2). The
 * priority is the cost of a wrong answer: money booked twice beats VAT booked
 * away beats a missing field beats a nudge beats an ÄTA classification.
 */
import { test, expect } from '@playwright/test';
import { purchaseQuestion } from '../src/components/project/import-review/purchaseQuestion';
import type { PurchaseRow } from '../src/components/project/import-review/purchaseRowModel';

const row = (over: Partial<PurchaseRow> = {}): PurchaseRow =>
  ({
    id: 'r1',
    kept: true,
    acknowledged: false,
    savedAsDocument: null,
    duplicateOfExisting: false,
    pairOf: null,
    pairOfId: null,
    pairPrimary: false,
    bookAsAta: false,
    issues: [],
    ...over,
  }) as unknown as PurchaseRow;

const ata = { proposalId: 'r1', overBy: 400, contractValue: 100000 };
const issue = (code: string, level: 'blocking' | 'warning', detail?: Record<string, unknown>) =>
  ({ code, level, field: 'total', detail }) as PurchaseRow['issues'][number];

test.describe('purchaseQuestion', () => {
  test('asks nothing of a clean row with no ÄTA suggestion', () => {
    expect(purchaseQuestion(row(), null)).toBeNull();
  });

  test('puts a duplicate pair before a net total', () => {
    const q = purchaseQuestion(
      row({ pairOf: 'IMG_1.jpg', pairOfId: 'r2', issues: [issue('total_looks_net', 'warning', { gross: 125 })] }),
      null,
    );
    expect(q).toEqual({ kind: 'pair', partnerFile: 'IMG_1.jpg', partnerId: 'r2' });
  });

  test('offers the gross when the total looks net', () => {
    expect(purchaseQuestion(row({ issues: [issue('total_looks_net', 'warning', { gross: 125 })] }), null)).toEqual({
      kind: 'net',
      gross: 125,
    });
  });

  test('prefers a blocking issue over a soft one', () => {
    const q = purchaseQuestion(row({ issues: [issue('vat_rate_off', 'warning'), issue('missing_total', 'blocking')] }), null);
    expect(q).toMatchObject({ kind: 'issue', blocking: true, issue: { code: 'missing_total' } });
  });

  test('asks about an existing duplicate even though it starts unticked', () => {
    expect(purchaseQuestion(row({ duplicateOfExisting: true, kept: false }), null)).toEqual({ kind: 'existing' });
  });

  test('asks ÄTA only once the doubts are answered, and not when already booked', () => {
    expect(purchaseQuestion(row({ acknowledged: true, issues: [issue('vat_rate_off', 'warning')] }), ata)).toMatchObject({ kind: 'ata' });
    expect(purchaseQuestion(row({ bookAsAta: true }), ata)).toBeNull();
  });

  test('asks nothing of a row saved as a document or left out', () => {
    expect(purchaseQuestion(row({ savedAsDocument: 'other' as PurchaseRow['savedAsDocument'], pairOfId: 'x', pairOf: 'y' }), ata)).toBeNull();
    expect(purchaseQuestion(row({ kept: false, issues: [issue('missing_total', 'blocking')] }), ata)).toBeNull();
  });
});
