import type { AtaSuggestion } from '@/services/agent/ataSuggestion';
import type { PurchaseRow } from './purchaseRowModel';

type Issue = PurchaseRow['issues'][number];

/** An amount the way the review prints it: kronor, decimals only when there are any. */
export const kr = (n: number, locale: string) =>
  `${n.toLocaleString(locale, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} kr`;

/**
 * The ONE question a purchase row asks, if any.
 *
 * A flagged row used to show up to eight buttons at once — merge, merge with,
 * read again, ÄTA, looks right, not a purchase, leave out — and the person had
 * to work out which of them the warning was about. A row now asks the question
 * its most expensive doubt raises, with two answers; every other action lives
 * in the row's ⋯ menu (docs/filer-granska-byggplan-2026-10.md, 2D.2).
 *
 * Priority = cost of a wrong answer: a duplicate books the money twice, a net
 * total books the VAT away, a blocking issue means a field is missing, a soft
 * issue is a nudge, and ÄTA is a classification, not an error.
 */
export type PurchaseQuestion =
  | { kind: 'pair'; partnerFile: string; partnerId: string }
  | { kind: 'existing' }
  | { kind: 'net'; gross: number }
  | { kind: 'issue'; issue: Issue; blocking: boolean }
  | { kind: 'ata'; suggestion: AtaSuggestion };

export function purchaseQuestion(row: PurchaseRow, ata: AtaSuggestion | null): PurchaseQuestion | null {
  if (row.savedAsDocument) return null;
  if (row.duplicateOfExisting && !row.acknowledged) return { kind: 'existing' };
  if (!row.kept) return null;
  if (!row.acknowledged) {
    if (row.pairOfId && row.pairOf) return { kind: 'pair', partnerFile: row.pairOf, partnerId: row.pairOfId };
    const net = row.issues.find((i) => i.code === 'total_looks_net');
    const gross = net?.detail?.gross;
    if (typeof gross === 'number') return { kind: 'net', gross };
    const blocking = row.issues.find((i) => i.level === 'blocking');
    if (blocking) return { kind: 'issue', issue: blocking, blocking: true };
    if (row.issues[0]) return { kind: 'issue', issue: row.issues[0], blocking: false };
  }
  if (ata && !row.bookAsAta) return { kind: 'ata', suggestion: ata };
  return null;
}
