import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InvoiceMethodDialog } from "@/components/invoices/InvoiceMethodDialog";
import { CreateQuoteDialog } from "./CreateQuoteDialog";
import { ProjectDocumentsCard } from "./overview/ProjectDocumentsCard";

interface Props {
  projectId: string;
  currency?: string | null;
  kind: "quote" | "invoice";
  /** The firm writes quotes and invoices here; everyone else reads the ones that were sent. */
  canCreate: boolean;
  isQuotePhase: boolean;
}

/** Ekonomi › Offerter and Ekonomi › Fakturor: every quote or invoice of the project in one list. */
export function ProjectDocumentsPage({ projectId, currency, kind, canCreate, isQuotePhase }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [dialogOpen, setDialogOpen] = useState(false);
  const isQuote = kind === "quote";

  const create = () => {
    // Once the job is running a new quote is an addition to the one already accepted.
    if (isQuote && !isQuotePhase) navigate(`/quotes/new?projectId=${projectId}&is_ata=true`);
    else setDialogOpen(true);
  };

  return (
    <div className="space-y-4" data-testid={`project-${kind}s`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-normal tracking-tight">{t(isQuote ? "quotes.title" : "invoices.title")}</h2>
        {canCreate && (
          <Button onClick={create} className="gap-1.5 max-md:h-11">
            <Plus className="h-4 w-4" />
            {t(isQuote ? "quotes.newQuote" : "invoices.newInvoice")}
          </Button>
        )}
      </div>
      <ProjectDocumentsCard projectId={projectId} currency={currency} kind={kind} excludeDrafts={!canCreate} />
      {canCreate && isQuote && <CreateQuoteDialog projectId={projectId} open={dialogOpen} onOpenChange={setDialogOpen} />}
      {canCreate && !isQuote && <InvoiceMethodDialog projectId={projectId} open={dialogOpen} onOpenChange={setDialogOpen} />}
    </div>
  );
}
