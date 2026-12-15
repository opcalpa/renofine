import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, FileSignature, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatCurrency } from "@/lib/currency";
import { documentToPay, invoiceLeftToPay } from "@/lib/documentToPay";
import { Tile } from "@/components/shared/Tile";
import type { UnpaidInvoice } from "./UnpaidInvoices";

/**
 * The homeowner's "väntar på dig" (beslut 27 okt § 5): the builder's invoices to pay and the changes and quotes
 * to answer. The firm's own view keeps its supplier invoices (UnpaidInvoices.tsx); this is the customer's side
 * of the same tiles. Amounts are what the customer pays: moms in, ROT off.
 */

/** Invoice statuses that ask the customer for money: sent, or paid in part. Draft, paid and cancelled do not. */
export const CUSTOMER_OPEN_INVOICE_STATUSES = ["sent", "partially_paid"] as const;

/** The builder's sent, unpaid invoices, shaped like the supplier invoices so the same tile shows them. */
export function useCustomerInvoicesToPay(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["customer-invoices-to-pay", projectId],
    enabled,
    queryFn: async (): Promise<UnpaidInvoice[]> => {
      const { data, error } = await supabase
        .from("invoices")
        .select("id, title, invoice_number, due_date, total_amount, vat_total, total_rot_deduction, total_after_rot, paid_amount")
        .eq("project_id", projectId)
        .in("status", [...CUSTOMER_OPEN_INVOICE_STATUSES])
        .order("due_date", { ascending: true, nullsFirst: false });
      if (error) {
        console.error("Failed to load invoices to pay:", error);
        return [];
      }
      return (data ?? [])
        .map((inv) => ({
          id: inv.id,
          vendor_name: inv.title,
          total: invoiceLeftToPay(inv),
          invoice_due_date: inv.due_date,
          invoice_number: inv.invoice_number,
          kind: "customer" as const,
        }))
        .filter((inv) => inv.total > 0);
    },
  });
}

export interface ApprovalItem {
  id: string;
  kind: "ata" | "quote";
  title: string;
  /** What saying yes costs the customer, inkl. moms (quotes also after ROT). */
  amount: number;
}

/** ÄTA waiting for the customer's yes, and quotes sent and not yet answered. */
export function useAwaitingApproval(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["awaiting-approval", projectId],
    enabled,
    queryFn: async (): Promise<ApprovalItem[]> => {
      const [ataRes, quoteRes] = await Promise.all([
        supabase
          .from("tasks")
          .select("id, title, budget")
          .eq("project_id", projectId)
          .eq("is_ata", true)
          .eq("ata_status", "pending")
          .order("created_at", { ascending: true }),
        supabase
          .from("quotes")
          .select("id, title, total_amount, vat_total, total_rot_deduction, total_after_rot")
          .eq("project_id", projectId)
          .eq("status", "sent")
          .order("created_at", { ascending: true }),
      ]);
      if (ataRes.error) console.error("Failed to load ÄTA awaiting approval:", ataRes.error);
      if (quoteRes.error) console.error("Failed to load quotes awaiting an answer:", quoteRes.error);
      const atas: ApprovalItem[] = (ataRes.data ?? []).map((task) => ({
        id: task.id,
        kind: "ata",
        title: task.title,
        // A task's price is stored ex moms; the customer reads it with moms.
        amount: Math.round((task.budget || 0) * 1.25),
      }));
      const quotes: ApprovalItem[] = (quoteRes.data ?? []).map((q) => ({
        id: q.id,
        kind: "quote",
        title: q.title,
        amount: Math.round(documentToPay(q)),
      }));
      return [...atas, ...quotes];
    },
  });
}

/** The "Att godkänna" tile. Renders nothing when nothing waits — the decision tray vanishes. */
export function ApprovalsTile({
  items,
  currency,
  open,
  onToggle,
}: {
  items: ApprovalItem[];
  currency: string;
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  if (items.length === 0) return null;
  const sum = items.reduce((n, item) => n + item.amount, 0);
  const afterRot = items.every((item) => item.kind === "quote");
  return (
    <Tile
      tone="warm"
      icon={<FileSignature className="h-3.5 w-3.5" />}
      kicker={t("approvals.title", "Att godkänna")}
      value={t("approvals.count", "{{count}} väntar på ditt svar", { count: items.length })}
      sub={`${formatCurrency(sum, currency)} ${afterRot ? t("upcomingPayments.inclVatAfterRot", "inkl. moms, efter ROT") : t("common.inclVat", "inkl. moms")}`}
      hint={
        <span className="inline-flex items-center gap-1">
          {open ? t("approvals.hide", "Dölj") : t("approvals.show", "Visa vad som väntar")}
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      }
      active={open}
      ariaExpanded={open}
      onClick={onToggle}
      testId="tile-approvals"
    />
  );
}

/** The list behind the tile: each row opens the place where the yes is given. */
export function ApprovalsPanel({
  items,
  currency,
  onOpen,
}: {
  items: ApprovalItem[];
  currency: string;
  onOpen: (item: ApprovalItem) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="overflow-hidden rounded-xl border bg-card" data-testid="panel-approvals">
      <div className="border-b px-4 py-3 text-sm font-medium md:px-5">
        {t("approvals.title", "Att godkänna")}
        <span className="text-muted-foreground"> · {t("approvals.panelHint", "klicka för att läsa och svara")}</span>
      </div>
      <div className="divide-y">
        {items.map((item) => (
          <button
            key={`${item.kind}-${item.id}`}
            type="button"
            onClick={() => onOpen(item)}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/50 md:px-5"
            data-testid={`approval-${item.kind}`}
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">{item.title}</span>
              <span className="text-xs text-muted-foreground">
                {item.kind === "ata"
                  ? t("approvals.kindAta", "Tilläggsarbete (ÄTA) utöver offerten")
                  : t("approvals.kindQuote", "Offert som väntar på ditt svar")}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-display text-base tabular-nums">{formatCurrency(item.amount, currency)}</span>
              <span className="block text-[10px] text-muted-foreground">
                {item.kind === "quote"
                  ? t("upcomingPayments.inclVatAfterRot", "inkl. moms, efter ROT")
                  : t("common.inclVat", "inkl. moms")}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        ))}
      </div>
    </div>
  );
}
