// Simplified read-only budget view shown to clients/viewers. Tasks/materials
// breakdown + total progress bar, no editing controls. Mounted from BudgetTab
// when isReadOnly is set.

import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Separator } from "@/components/ui/separator";
import { formatCurrency } from "@/lib/currency";
import type { BudgetRow } from "./shared/types";
import type { BudgetTotals } from "./shared/useBudgetFilters";
import { CustomerMoneySummary, FirmMoneySummary, type BudgetReader } from "./ReadOnlyMoneySummary";

export interface ReadOnlyBudgetViewProps {
  projectId: string;
  /** Whose eyes: the firm's (colleague, the landing scene) or the customer's (beslut 4 nov § 1). */
  reader: BudgetReader;
  rows: BudgetRow[];
  totals: BudgetTotals;
  projectBudget: number;
  extraTotal: number;
  currency?: string | null;
}

export function ReadOnlyBudgetView({
  projectId,
  reader,
  rows,
  totals,
  projectBudget,
  extraTotal,
  currency,
}: ReadOnlyBudgetViewProps): ReactNode {
  const { t } = useTranslation();

  // Paid work rows (UE and the firm's own registered payments); paid purchases come from the orders.
  const paidWork = rows.filter((r) => r.type === "task").reduce((s, r) => s + (r.paid || 0), 0);
  // Each krona once: ÄTA lives on the Tillägg line only, and material planned under a job is already in
  // that job's price (the agreed total is the jobs' sum), so only material outside any job is its own line.
  const taskTotal = rows.filter(r => r.type === "task" && !r.isAta).reduce((s, r) => s + r.budget, 0);
  const materialTotal = rows.filter(r => r.type === "material" && !r.isAta && !r.taskId).reduce((s, r) => s + r.budget, 0);
  // The firm's planned material inside the jobs is a cost, never part of the sum (pengar har riktning);
  // the customer never sees it.
  const materialInJobs = reader === "firm"
    ? rows.filter(r => r.type === "material" && !r.isAta && r.taskId).reduce((s, r) => s + r.budget, 0)
    : 0;
  // The agreed jobs room by room, as the quote prices them: open a room to see its jobs.
  const byRoom = (() => {
    const groups = new Map<string, { name: string; jobs: BudgetRow[]; sum: number }>();
    for (const row of rows) {
      if (row.type !== "task" || row.isAta) continue;
      const key = row.roomId ?? "";
      const group = groups.get(key) ?? { name: row.room ?? "", jobs: [], sum: 0 };
      group.jobs.push(row);
      group.sum += row.budget;
      groups.set(key, group);
    }
    return [...groups.entries()]
      .map(([key, g]) => ({ key, ...g }))
      .sort((a, b) => (a.key === "" ? 1 : b.key === "" ? -1 : b.sum - a.sum));
  })();

  return (
    <div className="space-y-5 sm:space-y-8">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('budget.title')}</h2>

      {reader === "customer" ? (
        <CustomerMoneySummary projectId={projectId} currency={currency} />
      ) : (
        <FirmMoneySummary
          projectId={projectId}
          customerPrice={projectBudget > 0 ? projectBudget : totals.taskPrice}
          cost={totals.cost}
          paidWork={paidWork}
          currency={currency}
        />
      )}

      {byRoom.length > 1 && (
        <div className="rounded-xl border bg-card p-6" data-testid="budget-by-room">
          <p className="mb-2 text-sm font-medium text-muted-foreground">{t('budget.simpleByRoom', 'Per room')}</p>
          {byRoom.map((room) => (
            <details key={room.key || "none"} className="group border-t first:border-t-0">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="flex items-baseline gap-3 text-sm">
                  <span aria-hidden className="text-muted-foreground transition-transform group-open:rotate-90">›</span>
                  {room.key ? room.name : t('budget.simpleNoRoom', 'Whole home')}
                  <span className="text-xs text-muted-foreground">
                    {t('budget.simpleJobs', { count: room.jobs.length, defaultValue: '{{count}} jobs' })}
                  </span>
                </span>
                <span className="font-medium tabular-nums">{formatCurrency(room.sum, currency)}</span>
              </summary>
              <ul className="m-0 list-none space-y-1.5 pb-3 pl-6">
                {room.jobs.map((job) => (
                  <li key={job.id} className="flex items-baseline justify-between gap-4 text-sm text-muted-foreground">
                    <span className="min-w-0 truncate">{job.name}</span>
                    <span className="tabular-nums">{formatCurrency(job.budget, currency)}</span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}

      {(taskTotal > 0 || materialTotal > 0) && (
        <div className="rounded-xl border bg-card p-6 space-y-3">
          <p className="text-sm font-medium text-muted-foreground">{t('budget.simpleBreakdown', 'Breakdown')}</p>
          {taskTotal > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-sm">{t('budget.simpleTasks', 'Work & services')}</span>
              <span className="font-medium">{formatCurrency(taskTotal, currency)}</span>
            </div>
          )}
          {materialInJobs > 0 && (
            <div className="flex items-center justify-between pl-4 text-muted-foreground" data-testid="budget-breakdown-material-in-jobs">
              <span className="text-xs">{t('budget.simpleMaterialInJobs', 'Material planned in the jobs, your cost')}</span>
              <span className="text-xs tabular-nums">{formatCurrency(materialInJobs, currency)}</span>
            </div>
          )}
          {materialTotal > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-sm">{t('budget.simpleMaterials', 'Materials & purchases')}</span>
              <span className="font-medium">{formatCurrency(materialTotal, currency)}</span>
            </div>
          )}
          {extraTotal > 0 && (
            <>
              <Separator />
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{t('budget.simpleExtra', 'Additions')}</span>
                <span className="font-medium text-muted-foreground">{formatCurrency(extraTotal, currency)}</span>
              </div>
              {/* The additions are agreed on top of the jobs: the total says so, so 3 840 kr is not left outside. */}
              <div className="flex items-center justify-between border-t pt-3" data-testid="budget-breakdown-total">
                <span className="text-sm font-medium">{t('budget.simpleTotalWithExtra', 'Total with additions')}</span>
                <span className="font-semibold tabular-nums">{formatCurrency(taskTotal + materialTotal + extraTotal, currency)}</span>
              </div>
            </>
          )}
        </div>
      )}

      {rows.length === 0 && (
        <div className="text-center py-8 text-muted-foreground">
          <p>{t('budget.simpleEmpty', 'No budget items yet. Your project manager will add costs as work progresses.')}</p>
        </div>
      )}
    </div>
  );
}
