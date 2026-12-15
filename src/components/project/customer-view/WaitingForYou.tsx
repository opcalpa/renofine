import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  ApprovalsPanel,
  ApprovalsTile,
  useAwaitingApproval,
  useCustomerInvoicesToPay,
} from "@/components/project/overview/WaitingForCustomer";
import { UnpaidInvoicesPanel, UnpaidInvoicesTile } from "@/components/project/overview/UnpaidInvoices";

interface WaitingForYouProps {
  projectId: string;
  currency: string;
  /** Opens the task where an ÄTA is answered. */
  onOpenTask: (taskId: string) => void;
}

/**
 * What the builder is waiting for the customer to answer or pay, on the page the customer lands on.
 * The same tiles as the homeowner's Översikt; gone when nothing waits (Modulregler: only "väntar" may vanish).
 */
export function WaitingForYou({ projectId, currency, onOpenTask }: WaitingForYouProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState<"approvals" | "payments" | null>(null);
  const { data: approvals = [] } = useAwaitingApproval(projectId, true);
  const { data: invoices = [] } = useCustomerInvoicesToPay(projectId, true);

  if (approvals.length === 0 && invoices.length === 0) return null;

  const toggle = (id: "approvals" | "payments") => setOpen((cur) => (cur === id ? null : id));
  const amountNote = t("upcomingPayments.inclVatAfterRot", "inkl. moms, efter ROT");

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4" data-testid="customer-waiting">
      <ApprovalsTile
        items={approvals}
        currency={currency}
        open={open === "approvals"}
        onToggle={() => toggle("approvals")}
      />
      <UnpaidInvoicesTile
        invoices={invoices}
        currency={currency}
        open={open === "payments"}
        onToggle={() => toggle("payments")}
        amountNote={t("common.inclVat", "inkl. moms")}
      />
      {open === "approvals" && approvals.length > 0 && (
        <div className="col-span-full">
          <ApprovalsPanel
            items={approvals}
            currency={currency}
            onOpen={(item) => (item.kind === "ata" ? onOpenTask(item.id) : navigate(`/quotes/${item.id}`))}
          />
        </div>
      )}
      {open === "payments" && invoices.length > 0 && (
        <div className="col-span-full">
          <UnpaidInvoicesPanel
            projectId={projectId}
            invoices={invoices}
            currency={currency}
            amountNote={amountNote}
            canMarkPaid={false}
            onOpenInvoice={(id) => navigate(`/invoices/${id}`)}
          />
        </div>
      )}
    </div>
  );
}
