import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  isPlanning: boolean;
  onInvoice: () => void;
  onQuote: () => void;
  onPurchase: () => void;
  onPayment: () => void;
}

/** The builder's "+ Faktura / Offert / Inköp / Inbetalning" — an input module. */
export function QuickActionsRow({ isPlanning, onInvoice, onQuote, onPurchase, onPayment }: Props) {
  const { t } = useTranslation();
  const actions = [
    { key: "invoice", label: t("overview.quickInvoice", "Faktura"), onClick: onInvoice },
    {
      key: "quote",
      label: isPlanning ? t("overview.quickQuote", "Offert") : t("overview.quickNewQuote", "Ny offert"),
      onClick: onQuote,
    },
    { key: "purchase", label: t("overview.quickPurchase", "Inköp"), onClick: onPurchase },
    { key: "payment", label: t("overview.quickPayment", "Inbetalning"), onClick: onPayment },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.map((a) => (
        <Button key={a.key} variant="outline" size="sm" onClick={a.onClick} className="gap-1.5">
          <Plus className="h-3.5 w-3.5" />
          {a.label}
        </Button>
      ))}
    </div>
  );
}
