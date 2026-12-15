import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { documentToPay, invoiceLeftToPay } from "@/lib/documentToPay";
import type { UnpaidInvoice } from "./UnpaidInvoices";

/**
 * The homeowner's "väntar på dig" (beslut 27 okt § 5): the builder's invoices to pay and the changes and quotes
 * to answer. The firm's own view keeps its supplier invoices (UnpaidInvoices.tsx); this is the customer's side
 * of the same card (WaitingOnYou.tsx). Amounts are what the customer pays: moms in, ROT off.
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
