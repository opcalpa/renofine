import { useNavigate } from "react-router-dom";
import { useAwaitingApproval, useCustomerInvoicesToPay } from "@/components/project/overview/WaitingForCustomer";
import { WaitingOnYou } from "@/components/project/overview/WaitingOnYou";

interface WaitingForYouProps {
  projectId: string;
  currency: string;
}

/**
 * What the builder is waiting for the customer to answer or pay, on the page the customer lands on: the same card
 * as on Översikt, without the site's part. Gone when nothing waits.
 */
export function WaitingForYou({ projectId, currency }: WaitingForYouProps) {
  const navigate = useNavigate();
  const { data: approvals = [] } = useAwaitingApproval(projectId, true);
  const { data: invoices = [] } = useCustomerInvoicesToPay(projectId, true);
  return (
    <WaitingOnYou
      projectId={projectId}
      currency={currency}
      approvals={approvals}
      invoices={invoices}
      onOpenQuote={(id) => navigate(`/quotes/${id}`)}
      onOpenInvoice={(id) => navigate(`/invoices/${id}`)}
    />
  );
}
