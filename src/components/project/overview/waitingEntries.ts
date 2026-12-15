import type { FieldInboxCard } from "@/hooks/useFieldInbox";
import type { UnpaidInvoice } from "./UnpaidInvoices";
import type { ApprovalItem } from "./WaitingForCustomer";

export type WaitingEntry =
  | { kind: "field"; key: string; card: FieldInboxCard }
  | { kind: "approval"; key: string; item: ApprovalItem }
  | { kind: "invoice"; key: string; invoice: UnpaidInvoice }
  | { kind: "orders"; key: string; count: number };

/** A question or a purchase keeps somebody on site from working; hours and a finished job do not. */
const stopsWork = (card: FieldInboxCard) => card.parts.some((p) => p.kind === "question" || p.kind === "purchase");

/**
 * Everything that waits, sorted by what the waiting costs: someone standing still on site, an answer the customer
 * owes, money with a date on it, then the reports that only need a look. The order is fixed, never recomputed by use.
 */
export function waitingEntries(input: {
  cards: FieldInboxCard[];
  approvals: ApprovalItem[];
  invoices: UnpaidInvoice[];
  /** All purchases sent in for approval; the ones in the field's cards are already there. */
  pendingOrders: number;
}): WaitingEntry[] {
  const field = (card: FieldInboxCard): WaitingEntry => ({ kind: "field", key: `field-${card.id}`, card });
  const fromField = input.cards.flatMap((c) => c.parts).filter((p) => p.kind === "purchase").length;
  const orders = input.pendingOrders - fromField;
  return [
    ...input.cards.filter(stopsWork).map(field),
    ...input.approvals.map((item): WaitingEntry => ({ kind: "approval", key: `${item.kind}-${item.id}`, item })),
    ...input.invoices.map((invoice): WaitingEntry => ({ kind: "invoice", key: `invoice-${invoice.id}`, invoice })),
    ...input.cards.filter((c) => !stopsWork(c)).map(field),
    ...(orders > 0 ? [{ kind: "orders", key: "orders", count: orders } as const] : []),
  ];
}
