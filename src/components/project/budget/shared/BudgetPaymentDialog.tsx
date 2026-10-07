import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { formatCurrency } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { PendingPayment } from "./useBudgetPaymentActions";
import { toPaymentTarget } from "./useBudgetSelection";

interface Props {
  pending: PendingPayment | null;
  busy: boolean;
  currency?: string | null;
  onCancel: () => void;
  onConfirm: (paidDate: string, amount?: number) => void;
}

const today = () => new Date().toISOString().slice(0, 10);

/** One question for the whole batch: when was it paid? Partial also asks how much. */
export function BudgetPaymentDialog({ pending, busy, currency, onCancel, onConfirm }: Props) {
  const { t } = useTranslation();
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState("");

  const isPartial = pending?.verb === "partial";
  const total = pending ? pending.rows.reduce((sum, r) => sum + toPaymentTarget(r).amount, 0) : 0;

  useEffect(() => {
    if (!pending) return;
    setDate(today());
    setAmount(pending.verb === "partial" && pending.rows[0].paid > 0 ? String(pending.rows[0].paid) : "");
  }, [pending]);

  const parsedAmount = Number(amount.replace(/\s/g, "").replace(",", "."));
  const amountValid = !isPartial || (parsedAmount > 0 && Number.isFinite(parsedAmount));

  return (
    <Dialog open={!!pending} onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>
            {isPartial
              ? t("budgetPayments.partialTitle", "Delbetalning")
              : t("budgetPayments.paidTitle", "Markera {{count}} poster som betalda", { count: pending?.rows.length ?? 0 })}
          </DialogTitle>
          <DialogDescription>
            {isPartial
              ? t("budgetPayments.partialDescription", "{{name}} · totalt {{total}}", {
                  name: pending?.rows[0].name ?? "",
                  total: formatCurrency(total, currency),
                })
              : t("budgetPayments.paidDescription", "Totalt {{total}}. Betaldatumet styr vilket år ROT-avdraget hamnar på.", {
                  total: formatCurrency(total, currency),
                })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {isPartial && (
            <div className="space-y-1.5">
              <Label htmlFor="budget-partial-amount">{t("budgetPayments.amount", "Betalt belopp")}</Label>
              <Input
                id="budget-partial-amount"
                inputMode="decimal"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="budget-paid-date">{t("budgetPayments.date", "När betalades det?")}</Label>
            <Input id="budget-paid-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button
            onClick={() => onConfirm(date, isPartial ? parsedAmount : undefined)}
            disabled={busy || !date || !amountValid}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("budgetPayments.confirm", "Spara")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
