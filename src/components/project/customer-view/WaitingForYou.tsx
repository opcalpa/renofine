import { useNavigate } from "react-router-dom";
import { useAwaitingApproval, useCustomerInvoicesToPay } from "@/components/project/overview/WaitingForCustomer";
import { WaitingOnYou } from "@/components/project/overview/WaitingOnYou";

interface WaitingForYouProps {
  projectId: string;
  currency: string;
  /** The firm looking at the customer's page: it sees the card, and never answers in the customer's place. */
  preview?: boolean;
}

/**
 * What the builder is waiting for the customer to answer or pay, on the page the customer lands on: the same card
 * as on Översikt, without the site's part. Gone when nothing waits.
 */
export function WaitingForYou({ projectId, currency, preview = false }: WaitingForYouProps) {
  const navigate = useNavigate();
  const { data: approvals = [] } = useAwaitingApproval(projectId, true);
  const { data: invoices = [] } = useCustomerInvoicesToPay(projectId, true);
  if (preview && !approvals.length && !invoices.length) return null;
  return (
    <fieldset disabled={preview} className="min-w-0">
    <WaitingOnYou
      projectId={projectId}
      currency={currency}
      approvals={approvals}
      invoices={invoices}
      onOpenQuote={(id) => navigate(`/quotes/${id}`)}
      onOpenInvoice={(id) => navigate(`/invoices/${id}`)}
    />
    </fieldset>
  );
}
