import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import type { BudgetRow } from "./types";
import type { useBudgetSelection } from "./useBudgetSelection";

interface Props {
  row: BudgetRow;
  selection: ReturnType<typeof useBudgetSelection>;
}

/** Leading checkbox in selection mode. Rows that cannot be paid keep the space so names stay aligned. */
export function SelectCheckbox({ row, selection }: Props) {
  const { t } = useTranslation();
  if (selection.linesOf(row).length === 0) return <span className="w-4 shrink-0" />;
  return (
    <Checkbox
      checked={selection.rowState(row)}
      onCheckedChange={() => selection.toggleRow(row)}
      onClick={(e) => e.stopPropagation()}
      aria-label={t("budgetPayments.selectRow", "Markera {{name}}", { name: row.name })}
    />
  );
}
