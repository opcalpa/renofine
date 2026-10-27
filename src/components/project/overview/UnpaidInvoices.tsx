import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ChevronDown, ChevronUp, Clock } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { formatCurrency } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { Tile } from "@/components/shared/Tile";
import { markPaid, restorePayments } from "@/services/budgetPaymentService";

export interface UnpaidInvoice {
  id: string;
  vendor_name: string;
  total: number;
  invoice_due_date: string | null;
  invoice_number: string | null;
  /** "customer": the builder's invoice to the customer — settled by the builder, never marked paid here. */
  kind?: "supplier" | "customer";
}

type T = (key: string, fallback?: string, opts?: Record<string, unknown>) => string;

const queryKey = (projectId: string) => ["unpaid-invoices", projectId];

/**
 * Supplier invoices read by Renaida and not yet paid — "Att betala".
 * Called once per page; the tile and the panel below it share the result.
 */
export function useUnpaidInvoices(projectId: string, enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;
    const channel = supabase
      .channel(`unpaid-invoices-${projectId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "purchase_orders", filter: `project_id=eq.${projectId}` },
        () => queryClient.invalidateQueries({ queryKey: queryKey(projectId) }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [projectId, enabled, queryClient]);

  return useQuery({
    queryKey: queryKey(projectId),
    enabled,
    queryFn: async (): Promise<UnpaidInvoice[]> => {
      const { data, error } = await supabase
        .from("purchase_orders")
        .select("id, vendor_name, total, invoice_due_date, invoice_number")
        .eq("project_id", projectId)
        .eq("source", "ai_invoice")
        .is("paid_at", null)
        .order("invoice_due_date", { ascending: true, nullsFirst: false });
      if (error) {
        console.error("Failed to load unpaid invoices:", error);
        return [];
      }
      return data ?? [];
    },
  });
}

function daysUntil(dateStr: string): number {
  const due = new Date(dateStr);
  const now = new Date();
  due.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  return Math.round((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function dueLabel(dateStr: string | null, t: T): string {
  if (!dateStr) return t("upcomingPayments.noDueDate", "Inget förfallodatum");
  const days = daysUntil(dateStr);
  if (days < 0) return t("upcomingPayments.overdueDays", "Förfallen för {{count}} dagar sedan", { count: -days });
  if (days === 0) return t("upcomingPayments.dueToday", "Förfaller idag");
  if (days === 1) return t("upcomingPayments.dueTomorrow", "Förfaller imorgon");
  return t("upcomingPayments.dueInDays", "Förfaller om {{count}} dagar", { count: days });
}

const isOverdue = (inv: UnpaidInvoice) => !!inv.invoice_due_date && daysUntil(inv.invoice_due_date) < 0;

/** The "väntar" tile. Renders nothing when nothing is unpaid — the decision tray vanishes. */
export function UnpaidInvoicesTile({
  invoices,
  currency,
  open,
  onToggle,
  amountNote,
}: {
  invoices: UnpaidInvoice[];
  currency: string;
  open: boolean;
  onToggle: () => void;
  /** Says what the sum is, e.g. "inkl. moms, efter ROT" for the customer. */
  amountNote?: string;
}) {
  const { t } = useTranslation();
  if (invoices.length === 0) return null;

  const sum = invoices.reduce((n, inv) => n + Number(inv.total || 0), 0);
  const overdue = invoices.filter(isOverdue).length;
  const amount = amountNote ? `${formatCurrency(sum, currency)} ${amountNote}` : formatCurrency(sum, currency);
  const status =
    overdue === invoices.length
      ? t("upcomingPayments.allOverdue", "alla förfallna")
      : overdue > 0
        ? t("upcomingPayments.someOverdue", "{{count}} förfallna", { count: overdue })
        : null;

  return (
    <Tile
      tone={overdue > 0 ? "attention" : "warm"}
      icon={<Clock className="h-3.5 w-3.5" />}
      kicker={t("upcomingPayments.title", "Att betala")}
      value={t("upcomingPayments.invoiceCount", "{{count}} fakturor", { count: invoices.length })}
      sub={status ? `${amount} · ${status}` : amount}
      hint={
        <span className="inline-flex items-center gap-1">
          {open ? t("upcomingPayments.hide", "Dölj") : t("upcomingPayments.show", "Visa fakturorna")}
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      }
      active={open}
      ariaExpanded={open}
      onClick={onToggle}
      testId="tile-upcoming-payments"
    />
  );
}

/** The list behind the tile: one row per invoice, "Betald" right there, the rest in Inköp. */
export function UnpaidInvoicesPanel({
  projectId,
  invoices,
  currency,
  onOpenInvoice,
  onViewAll,
  viewAllLabel,
  canMarkPaid = true,
  amountNote,
}: {
  projectId: string;
  invoices: UnpaidInvoice[];
  currency: string;
  onOpenInvoice?: (poId: string) => void;
  onViewAll?: () => void;
  viewAllLabel?: string;
  /** The firm marks its supplier invoices paid here; an invoice to the customer is settled by the firm. */
  canMarkPaid?: boolean;
  amountNote?: string;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState<string | null>(null);
  const sum = invoices.reduce((n, inv) => n + Number(inv.total || 0), 0);
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKey(projectId) });

  const handlePaid = async (inv: UnpaidInvoice) => {
    setSaving(inv.id);
    try {
      const { data: lines, error } = await supabase
        .from("materials")
        .select("id, price_total")
        .eq("purchase_order_id", inv.id);
      if (error) throw error;
      const today = new Date().toISOString().slice(0, 10);
      // An order with no lines still settles: settleOrders finds nothing open.
      const targets = (lines ?? []).map((l) => ({
        kind: "material" as const,
        id: l.id,
        amount: Number(l.price_total || 0),
        purchaseOrderId: inv.id,
      }));
      const snapshot = targets.length
        ? await markPaid(targets, today)
        : await markOrderOnlyPaid(inv.id);
      await refresh();
      toast.success(t("upcomingPayments.markedPaid", "{{vendor}} markerad som betald", { vendor: inv.vendor_name }), {
        action: {
          label: t("common.undo", "Ångra"),
          onClick: async () => {
            try {
              await restorePayments(snapshot);
              await refresh();
            } catch (err) {
              console.error("Undo mark paid failed:", err);
              toast.error(t("upcomingPayments.undoFailed", "Kunde inte ångra"));
            }
          },
        },
      });
    } catch (err) {
      console.error("Mark as paid failed:", err);
      toast.error(t("purchases.markPaidError", "Kunde inte markera som betald"));
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border bg-card" data-testid="panel-upcoming-payments">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3 md:px-5">
        <span className="text-sm font-medium">
          {t("upcomingPayments.title", "Att betala")} ·{" "}
          <span className="max-md:hidden">
            {t("upcomingPayments.invoiceCount", "{{count}} fakturor", { count: invoices.length })} ·{" "}
          </span>
          <span className="tabular-nums">{formatCurrency(sum, currency)}</span>
          {amountNote && <span className="text-muted-foreground"> {amountNote}</span>}
        </span>
        {onViewAll && (
          <button type="button" onClick={onViewAll} className="shrink-0 text-xs text-primary hover:underline">
            {viewAllLabel ?? t("upcomingPayments.viewAllInPurchases", "Visa alla i Inköp")}
          </button>
        )}
      </div>
      <div className="divide-y">
        {invoices.map((inv) => {
          const overdue = isOverdue(inv);
          return (
            <div key={inv.id} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
              <button
                type="button"
                onClick={() => onOpenInvoice?.(inv.id)}
                className="flex min-w-0 flex-1 items-start gap-3 text-left"
              >
                {overdue ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                ) : (
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                )}
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium hover:underline">
                    {inv.vendor_name}
                    {inv.invoice_number && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground tabular-nums max-md:hidden">
                        #{inv.invoice_number}
                      </span>
                    )}
                  </span>
                  <span
                    className={
                      overdue ? "text-xs text-rose-700 dark:text-rose-400" : "text-xs text-muted-foreground"
                    }
                  >
                    {dueLabel(inv.invoice_due_date, t as unknown as T)}
                  </span>
                </span>
              </button>
              <span className="shrink-0 font-display text-base tabular-nums">
                {formatCurrency(inv.total, currency)}
              </span>
              {canMarkPaid && inv.kind !== "customer" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-11 shrink-0 md:h-8"
                  disabled={saving === inv.id}
                  onClick={() => handlePaid(inv)}
                >
                  {t("upcomingPayments.markPaid", "Betald")}
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** An order without material lines: only paid_at to set, and to set back. */
async function markOrderOnlyPaid(orderId: string) {
  const { error } = await supabase
    .from("purchase_orders")
    .update({ paid_at: new Date().toISOString() })
    .eq("id", orderId);
  if (error) throw error;
  return { tasks: [], materials: [], orders: [{ id: orderId, paid_at: null }] };
}
