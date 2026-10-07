import { useTranslation } from "react-i18next";
import { Ban, CheckCircle2, CircleDollarSign, MoreHorizontal, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { BudgetRow } from "./types";
import type { PaymentVerb } from "./useBudgetPaymentActions";

interface Props {
  /** The payable rows behind this table row: itself, or a purchase order's lines. */
  rows: BudgetRow[];
  compact: boolean;
  onRun: (verb: PaymentVerb, rows: BudgetRow[]) => void;
}

/** The same verbs as the bulk bar, for one row. Partial only makes sense for a single post. */
export function RowPaymentMenu({ rows, compact, onRun }: Props) {
  const { t } = useTranslation();
  if (rows.length === 0) return null;

  const single = rows.length === 1 ? rows[0] : null;
  const anyPaid = rows.some((r) => r.paid > 0);
  const purchases = rows.filter((r) => r.type === "purchase");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={compact ? "h-6 w-6" : "h-8 w-8"}
          title={t("budgetPayments.menu", "Betalning")}
        >
          <MoreHorizontal className={compact ? "h-3 w-3" : "h-4 w-4"} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => onRun("paid", rows)}>
          <CheckCircle2 className="mr-2 h-4 w-4" />
          {single ? t("budgetPayments.paid", "Betald") : t("budgetPayments.paidAll", "Betald, alla {{count}} rader", { count: rows.length })}
        </DropdownMenuItem>
        {single && (
          <DropdownMenuItem onClick={() => onRun("partial", rows)}>
            <CircleDollarSign className="mr-2 h-4 w-4" />
            {t("budgetPayments.partial", "Delbetald…")}
          </DropdownMenuItem>
        )}
        {anyPaid && (
          <DropdownMenuItem onClick={() => onRun("unpaid", rows)}>
            <Undo2 className="mr-2 h-4 w-4" />
            {t("budgetPayments.unpaid", "Obetald")}
          </DropdownMenuItem>
        )}
        {purchases.length > 0 && (
          <DropdownMenuItem onClick={() => onRun("declined", purchases)}>
            <Ban className="mr-2 h-4 w-4" />
            {t("budgetPayments.declined", "Avslagen")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
