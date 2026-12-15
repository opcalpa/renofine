import { useTranslation } from "react-i18next";
import { format, formatDistanceToNow, parseISO } from "date-fns";
import { ChevronRight, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tile } from "@/components/shared/Tile";
import { formatCurrency } from "@/lib/currency";
import { getDateLocale } from "@/lib/dateFnsLocale";
import { useLatestMessage } from "@/hooks/useLatestMessage";
import type { BudgetStats, TaskStats } from "../overview/types";
import type { ActiveTask } from "./useClientViewData";

const card = "flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 md:p-5";
const kicker = "text-xs text-muted-foreground";

/** How far the work has come, when it is meant to be done, and what is going on now. */
export function ProgressCard({
  taskStats,
  loading,
  finishDate,
  activeTasks,
  onTaskClick,
  onAllTasks,
}: {
  taskStats: TaskStats;
  loading: boolean;
  finishDate?: string | null;
  activeTasks: ActiveTask[];
  onTaskClick: (taskId: string) => void;
  onAllTasks?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const finish = finishDate ? format(parseISO(finishDate), "d MMMM", { locale: getDateLocale(i18n.language) }) : null;
  return (
    <section className={card} data-testid="customer-progress">
      <span className={kicker}>{t("customerView.progress.label", "Så går det")}</span>
      <span className="font-display text-xl leading-snug md:text-2xl">
        {taskStats.total > 0
          ? t("customerView.progress.done", "{{done}} av {{total}} arbeten klara", { done: taskStats.completed, total: taskStats.total })
          : loading
            ? "—"
            : t("customerView.progress.none", "Arbetena läggs upp här")}
      </span>
      {taskStats.total > 0 && <Progress value={taskStats.percentage} className="h-1.5" />}
      {finish && <span className={kicker}>{t("customerView.progress.finish", "Planerat klart {{date}}", { date: finish })}</span>}
      {activeTasks.length > 0 && (
        <div className="-mx-2 flex flex-col">
          {activeTasks.slice(0, 3).map((task) => (
            <button
              key={task.id}
              type="button"
              onClick={() => onTaskClick(task.id)}
              className="flex min-h-11 items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-muted/50"
            >
              <span className="min-w-0 flex-1 truncate">{task.title}</span>
              <span className={kicker}>
                {task.status === "in_progress" ? t("statuses.inProgress", "Pågår") : t("statuses.toDo", "Att göra")}
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>
      )}
      {onAllTasks && (
        <Button variant="outline" className="mt-auto self-start max-md:h-11" onClick={onAllTasks}>
          {t("nav.allTasks", "Alla arbeten")}
        </Button>
      )}
    </section>
  );
}

/** The last message she may read, and the way to write one. */
export function LatestMessageCard({ projectId, preview, onOpen }: { projectId: string; preview: boolean; onOpen?: () => void }) {
  const { t, i18n } = useTranslation();
  const { data: latest, isLoading } = useLatestMessage(projectId, true, preview);
  return (
    <section className={card} data-testid="customer-latest-message">
      <span className={kicker}>
        {latest
          ? `${latest.authorName} · ${formatDistanceToNow(new Date(latest.createdAt), { addSuffix: true, locale: getDateLocale(i18n.language) })}`
          : t("nav.mobileNav.chat", "Meddelanden")}
      </span>
      <p className="line-clamp-4 whitespace-pre-line text-[15px] leading-relaxed">
        {latest?.content ?? (isLoading ? "" : t("customerView.message.none", "Här skriver du och firman till varandra."))}
      </p>
      {onOpen && (
        <Button variant="outline" className="mt-auto self-start max-md:h-11" onClick={onOpen}>
          {latest ? t("customerView.message.open", "Läs och skriv") : t("customerView.message.write", "Skriv ett meddelande")}
        </Button>
      )}
    </section>
  );
}

/** What the accepted quotes cost in all, as she pays it, and how much of it has been invoiced. */
export function ToPayTile({ budgetStats, currency, onOpen }: { budgetStats: BudgetStats; currency?: string | null; onOpen?: () => void }) {
  const { t } = useTranslation();
  if (!budgetStats.customerQuoteTotal) return null;
  return (
    <Tile
      icon={<Wallet className="h-3.5 w-3.5" />}
      kicker={t("customerView.toPay.label", "Avtalat att betala")}
      value={formatCurrency(budgetStats.customerQuoteTotal, currency)}
      sub={t("customerView.toPay.sub", "inkl. moms, efter ROT · {{amount}} fakturerat", {
        amount: formatCurrency(budgetStats.customerInvoicedToPay, currency),
      })}
      onClick={onOpen}
      testId="customer-to-pay"
    />
  );
}
