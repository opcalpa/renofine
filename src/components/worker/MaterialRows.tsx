/**
 * "Material som behövs": one row per thing, what and how many in his own words (beslut 18 nov § 16, 24).
 * The same rows in Fråga and in Rapportera; the firm answers them with Jag köper / Köp själv / Svara.
 */
import { useTranslation } from "react-i18next";
import { Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";

export interface MaterialRow {
  what: string;
  amount: string;
}

/** What the server's purchaseItems takes: the first number is the quantity, the rest of the amount stays in the name. */
export function materialItems(rows: MaterialRow[]): { name: string; quantity: number | null }[] {
  return rows
    .filter((r) => r.what.trim())
    .map((r) => {
      const amount = r.amount.trim();
      const n = amount.match(/\d+(?:[.,]\d+)?/);
      const rest = (n ? amount.replace(n[0], "") : amount).trim();
      return {
        name: rest ? `${r.what.trim()} (${rest})` : r.what.trim(),
        quantity: n ? parseFloat(n[0].replace(",", ".")) : null,
      };
    });
}

interface Props {
  rows: MaterialRow[];
  onChange: (rows: MaterialRow[]) => void;
  disabled?: boolean;
}

export function MaterialRows({ rows, onChange, disabled }: Props) {
  const { t } = useTranslation();
  const set = (i: number, patch: Partial<MaterialRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-2" data-testid="worker-material-rows">
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input
            value={r.what}
            onChange={(e) => set(i, { what: e.target.value })}
            placeholder={t("worker.send.materialWhat", "Vad, t.ex. målartejp")}
            className="h-11 min-w-0 flex-1 text-base"
            disabled={disabled}
            autoFocus={i === rows.length - 1 && !r.what}
            data-testid="worker-material-what"
          />
          <Input
            value={r.amount}
            onChange={(e) => set(i, { amount: e.target.value })}
            placeholder={t("worker.send.materialAmount", "Hur många")}
            className="h-11 w-28 text-base"
            disabled={disabled}
            data-testid="worker-material-amount"
          />
          <button
            type="button"
            onClick={() => onChange(rows.filter((_, j) => j !== i))}
            aria-label={t("worker.send.removeRow", "Ta bort raden")}
            className="flex h-11 w-11 shrink-0 items-center justify-center text-muted-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...rows, { what: "", amount: "" }])}
        disabled={disabled}
        className="flex min-h-10 items-center gap-1.5 text-[15px] text-primary"
        data-testid="worker-material-add"
      >
        <Plus className="h-4 w-4" />
        {t("worker.send.material", "Material som behövs")}
      </button>
    </div>
  );
}
