// The read-only budget's summary, said in the direction the money goes (beslut 4 nov § 1).
// The firm's eyes: Kundpris · Kostnad · varav betalt, where "varav betalt" is the same krona as Inköp's Betalt.
// The customer's eyes: Avtalat · Fakturerat · Betalat · Kvar att betala, from the quotes and invoices she got.
// The two directions are never added or compared on one line, and neither reads materials/tasks paid_amount
// for the customer: that is the firm's cost.

import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { Progress } from "@/components/ui/progress";
import { formatCurrency } from "@/lib/currency";
import { computePurchaseTotals } from "@/lib/purchaseTotals";

export type BudgetReader = "firm" | "customer";

interface FirmProps {
  projectId: string;
  customerPrice: number;
  cost: number;
  /** Paid work rows (UE, own invoices registered as paid): added to the paid orders. */
  paidWork: number;
  currency?: string | null;
}

function Figure({ label, value, hint, testId }: { label: string; value: string; hint?: string; testId?: string }) {
  return (
    <div data-testid={testId}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function FirmMoneySummary({ projectId, customerPrice, cost, paidWork, currency }: FirmProps): ReactNode {
  const { t } = useTranslation();
  const [paidOrders, setPaidOrders] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("purchase_orders")
      .select("id, total, status, paid_at")
      .eq("project_id", projectId)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.error("Failed to load purchase orders for the budget summary:", error);
          setPaidOrders(0);
          return;
        }
        setPaidOrders(computePurchaseTotals(data ?? []).paidTotal);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const paid = (paidOrders ?? 0) + paidWork;
  const paidPercent = cost > 0 ? Math.min(Math.round((paid / cost) * 100), 100) : 0;

  return (
    <div className="rounded-xl border bg-card p-6 space-y-4" data-testid="budget-firm-summary">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{t("budget.readOnly.customerPrice", "Customer price")}</p>
          <p className="text-3xl font-bold tabular-nums">{formatCurrency(customerPrice, currency)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("budget.readOnly.exVat", "excl. VAT")}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 border-t pt-4">
        <Figure label={t("budget.readOnly.cost", "Cost")} value={formatCurrency(cost, currency)} />
        <div className="text-right">
          <Figure
            testId="budget-firm-paid"
            label={t("budget.readOnly.paidOfCost", "of which paid")}
            value={paidOrders === null ? "…" : formatCurrency(paid, currency)}
            hint={t("budget.readOnly.paidOfCostHint", "Paid purchases and subcontractors")}
          />
        </div>
      </div>
      <Progress value={paidPercent} className="h-2" aria-label={t("budget.readOnly.paidOfCost", "of which paid")} />
    </div>
  );
}

interface CustomerMoney {
  agreed: number;
  invoiced: number;
  paid: number;
}

export function CustomerMoneySummary({ projectId, currency }: { projectId: string; currency?: string | null }): ReactNode {
  const { t } = useTranslation();
  const [money, setMoney] = useState<CustomerMoney | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      supabase.from("quotes").select("total_after_rot, status").eq("project_id", projectId).eq("status", "accepted"),
      supabase.from("invoices").select("total_after_rot, paid_amount, status").eq("project_id", projectId),
    ]).then(([quotes, invoices]) => {
      if (cancelled) return;
      if (quotes.error || invoices.error) {
        console.error("Failed to load quotes/invoices for the budget summary:", quotes.error ?? invoices.error);
        setMoney({ agreed: 0, invoiced: 0, paid: 0 });
        return;
      }
      const sent = (invoices.data ?? []).filter((i) => i.status !== "draft" && i.status !== "cancelled");
      setMoney({
        agreed: (quotes.data ?? []).reduce((s, q) => s + (Number(q.total_after_rot) || 0), 0),
        invoiced: sent.reduce((s, i) => s + (Number(i.total_after_rot) || 0), 0),
        paid: sent.reduce((s, i) => s + (Number(i.paid_amount) || 0), 0),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const fmt = (n: number | undefined) => (money ? formatCurrency(n ?? 0, currency) : "…");
  const left = money ? Math.max(money.agreed - money.paid, 0) : 0;
  const paidPercent = money && money.agreed > 0 ? Math.min(Math.round((money.paid / money.agreed) * 100), 100) : 0;

  return (
    <div className="rounded-xl border bg-card p-6 space-y-4" data-testid="budget-customer-summary">
      <div>
        <p className="text-sm text-muted-foreground">{t("budget.readOnly.agreed", "Agreed")}</p>
        <p className="text-3xl font-bold tabular-nums">{fmt(money?.agreed)}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{t("budget.readOnly.inclVatAfterRot", "incl. VAT, after ROT deduction")}</p>
      </div>
      <Progress value={paidPercent} className="h-2" aria-label={t("budget.readOnly.paid", "Paid")} />
      <div className="grid grid-cols-3 gap-4 border-t pt-4">
        <Figure label={t("budget.readOnly.invoiced", "Invoiced")} value={fmt(money?.invoiced)} />
        <Figure testId="budget-customer-paid" label={t("budget.readOnly.paid", "Paid")} value={fmt(money?.paid)} />
        <div className="text-right">
          <Figure label={t("budget.readOnly.leftToPay", "Left to pay")} value={money ? formatCurrency(left, currency) : "…"} />
        </div>
      </div>
    </div>
  );
}
