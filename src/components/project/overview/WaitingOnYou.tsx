import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/currency";
import { useCommentTranslation } from "@/hooks/useCommentTranslation";
import type { FieldInbox, FieldInboxCard } from "@/hooks/useFieldInbox";
import { FieldInboxSection, useWaitLabel } from "./FieldInboxSection";
import { dueLabel, isOverdue, useMarkInvoicePaid, type UnpaidInvoice } from "./UnpaidInvoices";
import type { ApprovalItem } from "./WaitingForCustomer";
import { ClientTaskSheet } from "../ClientTaskSheet";
import { waitingEntries, type WaitingEntry } from "./waitingEntries";

/** Rows in sight; the rest behind one click, so ten invoices never push the page away. */
const IN_SIGHT = 4;

interface WaitingOnYouProps {
  projectId: string;
  currency: string;
  /** What the people on site wait for; absent for the customer, whom the field never talks to. */
  field?: FieldInbox;
  approvals?: ApprovalItem[];
  invoices?: UnpaidInvoice[];
  /** Purchases sent in for approval that did not come from a worker's report. */
  pendingOrders?: number;
  onOpenQuote?: (id: string) => void;
  onOpenInvoice?: (id: string) => void;
  onOpenOrders?: () => void;
}

/**
 * "Väntar på dig": everything that needs this person's answer, in one card, the costliest wait first (someone
 * standing still on site, then answers the customer owes, then money). The first is open; the others are a row
 * each. Renders nothing when nothing waits (Modulregler: only "väntar" may vanish).
 */
export function WaitingOnYou({
  projectId,
  currency,
  field,
  approvals = [],
  invoices = [],
  pendingOrders = 0,
  onOpenQuote,
  onOpenInvoice,
  onOpenOrders,
}: WaitingOnYouProps) {
  const { t } = useTranslation();
  const waitLabel = useWaitLabel();
  const { markPaid, saving } = useMarkInvoicePaid(projectId);
  const { ensureTranslations, getTranslatedContent } = useCommentTranslation();
  const [openCard, setOpenCard] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  // A change is read and answered on the customer's own sheet, never in the firm's edit dialog.
  const [change, setChange] = useState<ApprovalItem | null>(null);

  const cards = field?.cards;
  const entries = useMemo(
    () => waitingEntries({ cards: cards ?? [], approvals, invoices, pendingOrders }),
    [cards, approvals, invoices, pendingOrders],
  );

  useEffect(() => {
    const words = (cards ?? []).filter((c) => c.textId && c.text.trim()).map((c) => ({ id: c.textId as string, content: c.text }));
    if (words.length > 0) void ensureTranslations(words);
  }, [cards, ensureTranslations]);

  if (entries.length === 0) return null;

  const first = entries[0];
  const opened = entries.some((e) => e.kind === "field" && e.card.id === openCard) ? openCard : first.kind === "field" ? first.card.id : null;
  const shown = showAll ? entries : entries.slice(0, IN_SIGHT);
  const hidden = entries.length - shown.length;

  const cardTitle = (card: FieldInboxCard) => {
    const words = card.textId ? getTranslatedContent(card.textId, card.text) : card.text;
    if (words.trim()) return words;
    const part = card.parts[0];
    if (part?.purchase) return `${part.purchase.quantity ? `${part.purchase.quantity} × ` : ""}${part.purchase.name}`;
    if (part?.hours) return t("waiting.hours", "{{count}} timmar att godkänna", { count: part.hours.value });
    if (part?.review) return t("fieldInbox.reviewLine", "{{title}} är anmält klart", { title: part.review.title });
    return t("fieldInbox.title", "Från fältet");
  };

  const line = (entry: WaitingEntry) => {
    switch (entry.kind) {
      case "field":
        return {
          title: cardTitle(entry.card),
          sub: [entry.card.authorName, entry.card.context, waitLabel(entry.card.createdAt).label].filter(Boolean).join(" · "),
          amount: null,
          late: waitLabel(entry.card.createdAt).urgent,
          action: t("waiting.show", "Visa"),
          open: () => setOpenCard(entry.card.id),
        };
      case "approval":
        return {
          title: entry.item.kind === "quote" ? entry.item.title || t("waiting.quote", "Offert") : entry.item.title,
          sub:
            entry.item.kind === "ata"
              ? `${t("waiting.ata", "Utöver offerten")} · ${t("common.inclVat", "inkl. moms")}`
              : t("upcomingPayments.inclVatAfterRot", "inkl. moms, efter ROT"),
          amount: entry.item.amount,
          late: false,
          action: t("waiting.readAndAnswer", "Läs och svara"),
          open: () => (entry.item.kind === "ata" ? setChange(entry.item) : onOpenQuote?.(entry.item.id)),
        };
      case "invoice":
        return {
          title: t("waiting.invoiceFrom", "Faktura: {{name}}", { name: entry.invoice.vendor_name }),
          sub: [
            entry.invoice.kind === "customer" ? t("upcomingPayments.inclVatAfterRot", "inkl. moms, efter ROT") : null,
            dueLabel(entry.invoice.invoice_due_date, t),
          ].filter(Boolean).join(" · "),
          amount: Number(entry.invoice.total || 0),
          late: isOverdue(entry.invoice),
          action: t("waiting.open", "Öppna"),
          open: () => onOpenInvoice?.(entry.invoice.id),
        };
      case "orders":
        return {
          title: t("waiting.orders", "{{count}} inköp att godkänna", { count: entry.count }),
          sub: t("nav.mobileNav.purchases", "Inköp"),
          amount: null,
          late: false,
          action: t("waiting.open", "Öppna"),
          open: () => onOpenOrders?.(),
        };
    }
  };

  return (
    <section
      aria-label={t("waiting.title", "Väntar på dig")}
      className="flex flex-col overflow-hidden rounded-xl border border-amber-700/25 bg-card"
      data-testid="waiting-on-you"
    >
      <div className="px-4 pt-3 text-[13px] font-semibold text-amber-800 dark:text-amber-400 md:px-5 md:pt-4" data-testid="waiting-count">
        {t("waiting.title", "Väntar på dig")}
        {entries.length > 1 && ` · ${entries.length}`}
      </div>
      {shown.map((entry, i) => {
        const lead = i === 0;
        if (entry.kind === "field" && field && entry.card.id === opened) {
          return (
            <div key={entry.key} className={cn("rf-paper bg-transparent p-3 md:px-4", !lead && "border-t")} data-testid="waiting-field-open">
              <FieldInboxSection projectId={projectId} enabled currency={currency} inbox={{ ...field, cards: [entry.card] }} />
            </div>
          );
        }
        const row = line(entry);
        return (
          <div
            key={entry.key}
            className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 md:px-5", !lead && "border-t", lead && "pb-4")}
            data-testid={`waiting-${entry.kind === "approval" ? entry.item.kind : entry.kind}`}
          >
            <span className={cn("flex min-w-0 flex-1 flex-col gap-0.5", lead && "basis-full md:basis-0")}>
              <span className={lead ? "font-display text-xl leading-snug md:text-2xl" : "line-clamp-2 text-sm font-medium"}>{row.title}</span>
              <span className={cn("flex items-center gap-1 text-xs", row.late ? "text-rose-700 dark:text-rose-400" : "text-muted-foreground")}>
                {row.late && entry.kind === "invoice" && <AlertCircle className="h-3.5 w-3.5 shrink-0" />}
                {row.sub}
              </span>
            </span>
            {row.amount !== null && (
              <span className={cn("shrink-0 whitespace-nowrap tabular-nums", lead ? "font-display text-xl max-md:mr-auto" : "text-sm")}>
                {formatCurrency(row.amount, currency)}
              </span>
            )}
            <span className="flex shrink-0 gap-2">
              {entry.kind === "invoice" && entry.invoice.kind !== "customer" && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="max-md:h-11"
                  disabled={saving === entry.invoice.id}
                  onClick={() => void markPaid(entry.invoice)}
                >
                  {t("upcomingPayments.markPaid", "Betald")}
                </Button>
              )}
              <Button variant={lead ? "default" : "outline"} size={lead ? "default" : "sm"} className="max-md:h-11" onClick={row.open}>
                {row.action}
              </Button>
            </span>
          </div>
        );
      })}
      {hidden > 0 && (
        <button type="button" className="h-11 border-t text-sm text-primary hover:bg-muted/50" onClick={() => setShowAll(true)}>
          {t("waiting.showAll", "Visa {{count}} till", { count: hidden })}
        </button>
      )}
      <ClientTaskSheet
        taskId={change?.id ?? null}
        projectId={projectId}
        open={change !== null}
        onOpenChange={(open) => !open && setChange(null)}
        approval={change ? { amount: change.amount, currency } : null}
      />
    </section>
  );
}
