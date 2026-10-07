import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  markDeclined,
  markPaid,
  markPartiallyPaid,
  markUnpaid,
  restorePayments,
  type PaymentSnapshot,
} from "@/services/budgetPaymentService";
import type { BudgetRow } from "./types";
import { toPaymentTarget } from "./useBudgetSelection";

export type PaymentVerb = "paid" | "partial" | "unpaid" | "declined";

/** Paid and partial ask for a date (ROT follows the payment year); the others run directly. */
export interface PendingPayment {
  verb: "paid" | "partial";
  rows: BudgetRow[];
}

export function useBudgetPaymentActions(onChanged: () => void, onDone?: () => void) {
  const { t } = useTranslation();
  const [pending, setPending] = useState<PendingPayment | null>(null);
  const [busy, setBusy] = useState(false);

  const finish = useCallback(
    (snapshot: PaymentSnapshot, message: string) => {
      onChanged();
      onDone?.();
      toast.success(message, {
        duration: 8000,
        action: {
          label: t("common.undo", "Ångra"),
          onClick: () => {
            restorePayments(snapshot)
              .then(() => {
                onChanged();
                toast.success(t("budgetPayments.undone", "Ångrat"));
              })
              .catch((err) => {
                console.error("Undo payment failed:", err);
                toast.error(t("budgetPayments.undoFailed", "Kunde inte ångra"));
              });
          },
        },
      });
    },
    [onChanged, onDone, t]
  );

  const guard = useCallback(
    async (work: () => Promise<void>) => {
      setBusy(true);
      try {
        await work();
      } catch (err) {
        console.error("Budget payment action failed:", err);
        toast.error(t("budgetPayments.failed", "Kunde inte spara betalningen"));
        onChanged();
      } finally {
        setBusy(false);
      }
    },
    [onChanged, t]
  );

  const run = useCallback(
    (verb: PaymentVerb, rows: BudgetRow[]) => {
      if (rows.length === 0) return;
      if (verb === "paid" || verb === "partial") {
        setPending({ verb, rows });
        return;
      }
      const targets = rows.map(toPaymentTarget);
      void guard(async () => {
        if (verb === "unpaid") {
          const snap = await markUnpaid(targets);
          finish(snap, t("budgetPayments.doneUnpaid", "{{count}} poster markerade obetalda", { count: rows.length }));
        } else {
          const snap = await markDeclined(targets);
          finish(snap, t("budgetPayments.doneDeclined", "{{count}} poster avslagna", { count: rows.length }));
        }
      });
    },
    [finish, guard, t]
  );

  const confirm = useCallback(
    (paidDate: string, amount?: number) => {
      if (!pending) return;
      const { verb, rows } = pending;
      void guard(async () => {
        if (verb === "partial" && amount != null) {
          const snap = await markPartiallyPaid(toPaymentTarget(rows[0]), amount, paidDate);
          finish(snap, t("budgetPayments.donePartial", "Delbetalning sparad"));
        } else {
          const snap = await markPaid(rows.map(toPaymentTarget), paidDate);
          finish(snap, t("budgetPayments.donePaid", "{{count}} poster markerade betalda", { count: rows.length }));
        }
        setPending(null);
      });
    },
    [finish, guard, pending, t]
  );

  return { pending, cancel: () => setPending(null), run, confirm, busy };
}
