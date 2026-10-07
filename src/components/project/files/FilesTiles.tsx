import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, FileQuestion, Wallet } from "lucide-react";
import { Tile } from "@/components/shared/Tile";
import type { FileLink } from "./types";

/** Categories whose papers carry money, in the order a builder reads them. */
const MONEY: { category: string; labelKey: string; fallback: string }[] = [
  { category: "Offert", labelKey: "fileStats.quote", fallback: "Offerter" },
  { category: "Faktura", labelKey: "fileStats.invoice", fallback: "Fakturor" },
  { category: "Kvitto", labelKey: "fileStats.receipt", fallback: "Kvitton" },
];

interface FilesTilesProps {
  fileLinks: FileLink[];
  allFilePaths: string[];
  getCategory: (path: string) => string;
  activeFilter: string | null;
  missingFilter: string | null;
  onFilterChange: (category: string | null) => void;
  onFilterMissing: (category: string) => void;
  /** "Att stämma av" — rendered by the page that owns imports, or nothing. */
  importTile?: ReactNode;
}

/**
 * The indicators above the Files list.
 *
 * Replaces six stat cards where three amber "saknar belopp" lines sat side by
 * side and a lone "65 att tolka" card had nothing around it. What waits for the
 * person comes first and vanishes at zero; the money papers share one tile,
 * each line still a filter. Counts for the other types live on the folder
 * headers below, where the files are.
 */
export function FilesTiles({
  fileLinks,
  allFilePaths,
  getCategory,
  activeFilter,
  missingFilter,
  onFilterChange,
  onFilterMissing,
  importTile,
}: FilesTilesProps) {
  const { t } = useTranslation();

  const stats = useMemo(() => {
    const amountByPath = new Map<string, number>();
    for (const link of fileLinks) {
      if (link.invoice_amount != null && !amountByPath.has(link.file_path)) {
        amountByPath.set(link.file_path, Number(link.invoice_amount));
      }
    }
    const money = new Map<string, { count: number; amount: number | null; missing: number }>();
    let unclassified = 0;
    for (const path of allFilePaths) {
      const cat = getCategory(path);
      if (!cat) {
        unclassified++;
        continue;
      }
      if (!MONEY.some((m) => m.category === cat)) continue;
      const entry = money.get(cat) ?? { count: 0, amount: null, missing: 0 };
      entry.count++;
      const amount = amountByPath.get(path);
      if (amount != null) entry.amount = (entry.amount ?? 0) + amount;
      else entry.missing++;
      money.set(cat, entry);
    }
    return { money, unclassified };
  }, [fileLinks, allFilePaths, getCategory]);

  const kr = (n: number) => `${new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 0 }).format(n)} kr`;
  const moneyRows = MONEY.filter((m) => stats.money.has(m.category));

  if (!importTile && stats.unclassified === 0 && moneyRows.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {importTile}

      {stats.unclassified > 0 && (
        <Tile
          tone="warm"
          icon={<FileQuestion className="h-3.5 w-3.5" />}
          kicker={t("fileStats.toInterpret", "Att tolka")}
          value={t("fileStats.filesCount", "{{count}} filer", { count: stats.unclassified })}
          sub={t("fileStats.toInterpretSub", "Vet inte vad de är än")}
          hint={
            activeFilter === "__unclassified__"
              ? t("fileStats.showAll", "Visa alla ▴")
              : t("fileStats.showThem", "Visa dem ▾")
          }
          active={activeFilter === "__unclassified__"}
          ariaExpanded={activeFilter === "__unclassified__"}
          onClick={() => onFilterChange(activeFilter === "__unclassified__" ? null : "__unclassified__")}
        />
      )}

      {moneyRows.length > 0 && (
        <Tile
          icon={<Wallet className="h-3.5 w-3.5" />}
          kicker={t("fileStats.moneyPapers", "Offerter, fakturor, kvitton")}
          value={moneyRows.reduce((n, m) => n + (stats.money.get(m.category)?.count ?? 0), 0)}
          className="col-span-2 md:col-span-1"
        >
          <span className="mt-1 flex flex-col gap-0.5">
            {moneyRows.map((m) => {
              const s = stats.money.get(m.category)!;
              const active = activeFilter === m.category && !missingFilter;
              return (
                <span key={m.category} className="flex items-baseline gap-2 text-xs">
                  <button
                    type="button"
                    className={`min-w-0 truncate text-left hover:underline ${active ? "font-medium text-primary" : "text-foreground"}`}
                    onClick={() => onFilterChange(active ? null : m.category)}
                    aria-pressed={active}
                  >
                    {t(m.labelKey, m.fallback)} {s.count}
                  </button>
                  {s.amount != null && <span className="tabular-nums text-muted-foreground">{kr(s.amount)}</span>}
                  {s.missing > 0 && (
                    <button
                      type="button"
                      className="ml-auto inline-flex shrink-0 items-center gap-1 text-amber-700 hover:underline dark:text-amber-400"
                      onClick={() => onFilterMissing(m.category)}
                      title={t("fileStats.missingAmountHint", "Visa dem som saknar belopp")}
                    >
                      <AlertTriangle className="h-3 w-3" />
                      {s.missing} {t("fileStats.missingAmount", "saknar belopp")}
                    </button>
                  )}
                </span>
              );
            })}
          </span>
        </Tile>
      )}
    </div>
  );
}
