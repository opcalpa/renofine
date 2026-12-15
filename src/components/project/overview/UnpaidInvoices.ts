import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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

const queryKey = (projectId: string) => ["unpaid-invoices", projectId];

/**
 * Supplier invoices read by Renaida and not yet paid — rows in "Väntar på dig".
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

export function dueLabel(dateStr: string | null, t: TFunction): string {
  if (!dateStr) return t("upcomingPayments.noDueDate", "Inget förfallodatum");
  const days = daysUntil(dateStr);
  if (days < 0) return t("upcomingPayments.overdueDays", "Förfallen för {{count}} dagar sedan", { count: -days });
  if (days === 0) return t("upcomingPayments.dueToday", "Förfaller idag");
  if (days === 1) return t("upcomingPayments.dueTomorrow", "Förfaller imorgon");
  return t("upcomingPayments.dueInDays", "Förfaller om {{count}} dagar", { count: days });
}

export const isOverdue = (inv: UnpaidInvoice) => !!inv.invoice_due_date && daysUntil(inv.invoice_due_date) < 0;

/** "Betald" on a supplier invoice: settles its order and lines, with Ångra in the receipt. */
export function useMarkInvoicePaid(projectId: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKey(projectId) });

  const markPaidNow = async (inv: UnpaidInvoice) => {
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

  return { markPaid: markPaidNow, saving };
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
