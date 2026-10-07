import { useTranslation } from "react-i18next";
import { Ban, CheckCircle2, CheckSquare, Loader2, Undo2, X } from "lucide-react";
import { formatCurrency } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import type { BudgetRow } from "./types";
import type { PaymentVerb } from "./useBudgetPaymentActions";
import { toPaymentTarget } from "./useBudgetSelection";

interface Props {
  active: boolean;
  selectedRows: BudgetRow[];
  busy: boolean;
  currency?: string | null;
  onStart: () => void;
  onStop: () => void;
  onRun: (verb: PaymentVerb, rows: BudgetRow[]) => void;
}

/** "Markera" until selection is on; then the count, the sum and the bulk verbs. */
export function BudgetBulkBar({ active, selectedRows, busy, currency, onStart, onStop, onRun }: Props) {
  const { t } = useTranslation();

  if (!active) {
    return (
      <Button variant="outline" size="sm" className="gap-1.5" onClick={onStart}>
        <CheckSquare className="h-3.5 w-3.5" />
        {t("budgetPayments.select", "Markera")}
      </Button>
    );
  }

  const count = selectedRows.length;
  const total = selectedRows.reduce((sum, r) => sum + toPaymentTarget(r).amount, 0);
  const hasPurchase = selectedRows.some((r) => r.type === "purchase");

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2">
      <span className="text-sm font-medium tabular-nums">
        {count === 0
          ? t("budgetPayments.noneSelected", "Markera poster i tabellen")
          : t("budgetPayments.selected", "{{count}} valda · {{total}}", { count, total: formatCurrency(total, currency) })}
      </span>
      {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
      <div className="flex flex-wrap items-center gap-2 md:ml-auto">
        <Button size="sm" className="gap-1.5" disabled={count === 0 || busy} onClick={() => onRun("paid", selectedRows)}>
          <CheckCircle2 className="h-3.5 w-3.5" />
          {t("budgetPayments.paid", "Betald")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5"
          disabled={count === 0 || busy}
          onClick={() => onRun("unpaid", selectedRows)}
        >
          <Undo2 className="h-3.5 w-3.5" />
          {t("budgetPayments.unpaid", "Obetald")}
        </Button>
        {hasPurchase && (
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            disabled={busy}
            onClick={() => onRun("declined", selectedRows.filter((r) => r.type === "purchase"))}
          >
            <Ban className="h-3.5 w-3.5" />
            {t("budgetPayments.declined", "Avslagen")}
          </Button>
        )}
        <Button size="sm" variant="ghost" className="gap-1.5" onClick={onStop}>
          <X className="h-3.5 w-3.5" />
          {t("budgetPayments.done", "Klar")}
        </Button>
      </div>
    </div>
  );
}
