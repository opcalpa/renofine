import { useTranslation } from "react-i18next";
import { Progress } from "@/components/ui/progress";
import { Tile } from "@/components/shared/Tile";
import { CheckSquare, Calendar, Wallet, ShoppingCart, AlertTriangle } from "lucide-react";
import { formatCurrency } from "@/lib/currency";
import type { TaskStats, BudgetStats, OrderStats, TimelineStats, OverviewNavigation } from "./types";

interface PulseTilesProps {
  taskStats: TaskStats;
  budgetStats: BudgetStats;
  orderStats: OrderStats;
  timelineStats: TimelineStats;
  navigation: OverviewNavigation;
  currency?: string | null;
  isBuilder?: boolean;
  loading?: boolean;
  /** False when the purchases tab is module-gated off for the viewer's role. */
  showOrders?: boolean;
}

/**
 * How far the work has come is orientation, not an alarm: a new project read as a red "0/0"
 * (ux-rond 13 nov, husregel 11). Red belongs to what is late or blocked, said on the row below.
 */
function getTaskColor(percentage: number): string {
  return percentage >= 100 ? "text-green-600 dark:text-green-400" : "text-foreground";
}

function getTaskBarColor(percentage: number): string {
  return percentage >= 100 ? "[&>div]:bg-green-500" : "";
}

function getTimelineColor(days: number | null, taskPercentage: number): string {
  if (days === null) return "text-muted-foreground";
  if (days < 7) return "text-red-600 dark:text-red-400";
  if (days <= 30) {
    return taskPercentage < 25
      ? "text-red-600 dark:text-red-400"
      : "text-amber-600 dark:text-amber-400";
  }
  // > 30 days: green unless less than half done
  return taskPercentage < 50
    ? "text-amber-600 dark:text-amber-400"
    : "text-green-600 dark:text-green-400";
}

function getBudgetColor(percentage: number): string {
  if (percentage > 80) return "text-red-600 dark:text-red-400";
  if (percentage >= 60) return "text-amber-600 dark:text-amber-400";
  return "text-green-600 dark:text-green-400";
}

function getBudgetBarColor(percentage: number): string {
  if (percentage > 80) return "[&>div]:bg-red-500";
  if (percentage >= 60) return "[&>div]:bg-amber-500";
  return "[&>div]:bg-green-500";
}

function getOrderColor(count: number): string {
  return count > 0
    ? "text-amber-600 dark:text-amber-400"
    : "text-green-600 dark:text-green-400";
}

/**
 * Läget — four tiles that sit in the overview's grid beside "Att betala" and
 * "Rapportera". Returns grid children, not a grid: the page owns the columns.
 */
export function PulseTiles({
  taskStats,
  budgetStats,
  orderStats,
  timelineStats,
  navigation,
  currency,
  isBuilder,
  loading,
  showOrders = true,
}: PulseTilesProps) {
  const { t } = useTranslation();
  const PLACEHOLDER = "—";
  const icon = "h-3.5 w-3.5";
  const contractView = isBuilder && budgetStats.contractTotal > 0;
  // A homeowner with an accepted quote: invoiced to pay against the quote, both inkl. moms.
  const customerView = !isBuilder && budgetStats.customerQuoteTotal > 0;

  return (
    <>
      <Tile
        icon={<CheckSquare className={icon} />}
        kicker={t("overview.pulseCards.tasks")}
        value={loading ? PLACEHOLDER : `${taskStats.completed}/${taskStats.total}`}
        valueClassName={loading ? "text-muted-foreground" : getTaskColor(taskStats.percentage)}
        onClick={() => navigation.onNavigateToTasks()}
      >
        <Progress
          value={loading ? 0 : taskStats.percentage}
          className={`mt-1 h-1.5 ${loading ? "" : getTaskBarColor(taskStats.percentage)}`}
        />
        {!loading && (taskStats.overdue.length > 0 || taskStats.blockedOrOnHold.length > 0) ? (
          <span className="mt-1 flex flex-wrap items-center gap-1 text-xs">
            <AlertTriangle className="h-3 w-3 shrink-0 text-red-500" />
            {taskStats.overdue.length > 0 && (
              <span className="text-red-600 dark:text-red-400">
                {t("overview.pulseCards.overdueCount", { count: taskStats.overdue.length })}
              </span>
            )}
            {taskStats.overdue.length > 0 && taskStats.blockedOrOnHold.length > 0 && (
              <span className="text-muted-foreground">·</span>
            )}
            {taskStats.blockedOrOnHold.length > 0 && (
              <span className="text-amber-600 dark:text-amber-400">
                {t("overview.pulseCards.blockedCount", { count: taskStats.blockedOrOnHold.length })}
              </span>
            )}
          </span>
        ) : (
          !loading && (
            <span className="text-xs text-muted-foreground">
              {t("overview.pulseCards.tasksLeft", "{{count}} kvar", { count: taskStats.total - taskStats.completed })}
            </span>
          )
        )}
      </Tile>

      <Tile
        icon={<Calendar className={icon} />}
        kicker={t("overview.pulseCards.timeline")}
        value={
          timelineStats.daysRemaining === null
            ? t("overview.pulseCards.noDeadlineSet")
            : timelineStats.daysRemaining < 0
              ? t("overview.pulseCards.daysOverdue", { count: Math.abs(timelineStats.daysRemaining) })
              : t("overview.pulseCards.daysRemaining", { count: timelineStats.daysRemaining })
        }
        valueClassName={
          timelineStats.daysRemaining === null
            ? "text-base text-muted-foreground"
            : getTimelineColor(timelineStats.daysRemaining, taskStats.percentage)
        }
        sub={
          timelineStats.daysRemaining !== null && timelineStats.daysRemaining < 0
            ? t("overview.pulseCards.endDatePassed", "Slutdatum passerat")
            : undefined
        }
        onClick={() =>
          timelineStats.daysRemaining === null ? navigation.onOpenSettings() : navigation.onNavigateToTasks()
        }
      />

      <Tile
        icon={<Wallet className={icon} />}
        kicker={t("overview.pulseCards.budget")}
        value={
          loading ? (
            PLACEHOLDER
          ) : contractView ? (
            formatCurrency(budgetStats.contractTotal, currency, { compact: true })
          ) : customerView ? (
            <>
              {formatCurrency(budgetStats.customerInvoicedToPay, currency, { compact: true })}
              <span className="text-base text-muted-foreground">
                {" / "}
                {formatCurrency(budgetStats.customerQuoteTotal, currency, { compact: true })}
              </span>
            </>
          ) : budgetStats.total ? (
            <>
              {formatCurrency(budgetStats.spent, currency, { compact: true })}
              <span className="text-base text-muted-foreground">
                {" / "}
                {formatCurrency(budgetStats.total, currency, { compact: true })}
              </span>
            </>
          ) : (
            t("overview.pulseCards.noBudgetSet")
          )
        }
        valueClassName={
          loading
            ? "text-muted-foreground"
            : contractView || customerView
              ? "text-foreground"
              : budgetStats.total
                ? getBudgetColor(budgetStats.percentage)
                : "text-base text-muted-foreground"
        }
        onClick={() =>
          !budgetStats.total && !budgetStats.contractTotal
            ? navigation.onOpenSettings()
            : navigation.onNavigateToBudget()
        }
      >
        {!loading && contractView && (
          <>
            <span className="text-xs text-muted-foreground" data-testid="pulse-budget-builder">
              {t("overview.pulseCards.invoicedOfContract", "{{amount}} fakturerat av avtalat, ex moms ({{percent}} %)", {
                amount: formatCurrency(budgetStats.invoicedTotal, currency, { compact: true }),
                percent: budgetStats.invoicedPercent,
              })}
            </span>
            {budgetStats.estimatedProfit > 0 && (
              <span className="truncate text-xs text-green-600 dark:text-green-400">
                {t("overview.pulseCards.estProfit")} ~
                {formatCurrency(budgetStats.estimatedProfit, currency, { compact: true })}
              </span>
            )}
            <Progress value={Math.min(budgetStats.invoicedPercent, 100)} className="mt-1 h-1.5 [&>div]:bg-green-500" />
          </>
        )}
        {!loading && customerView && (
          <>
            <span className="truncate text-xs text-muted-foreground" data-testid="pulse-budget-customer">
              {t("overview.pulseCards.customerInvoiced", "fakturerat av offerten, inkl. moms och efter ROT")}
            </span>
            <Progress
              value={Math.min((budgetStats.customerInvoicedToPay / budgetStats.customerQuoteTotal) * 100, 100)}
              className="mt-1 h-1.5 [&>div]:bg-gray-500"
            />
          </>
        )}
        {!loading && !contractView && !customerView && !!budgetStats.total && (
          <>
            <Progress
              value={Math.min(budgetStats.percentage, 100)}
              className={`mt-1 h-1.5 ${getBudgetBarColor(budgetStats.percentage)}`}
            />
            {budgetStats.isWarning && (
              <span className="mt-1 flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-3 w-3 shrink-0 text-amber-500" />
                {t("overview.pulseCards.budgetAt", { percentage: Math.round(budgetStats.percentage) })}
              </span>
            )}
          </>
        )}
      </Tile>

      {/* Hidden when the purchases tab is module-gated off for the role
          (homeowner): the click landed on "Ingen behörighet" otherwise */}
      {showOrders && (
        <Tile
          icon={<ShoppingCart className={icon} />}
          kicker={t("overview.pulseCards.orders")}
          value={loading ? PLACEHOLDER : orderStats.pendingCount}
          valueClassName={loading ? "text-muted-foreground" : getOrderColor(orderStats.pendingCount)}
          sub={
            loading
              ? undefined
              : orderStats.pendingCount > 0
                ? t("overview.pulseCards.needsReview")
                : t("overview.pulseCards.noPending")
          }
          onClick={() => navigation.onNavigateToPurchases()}
        />
      )}
    </>
  );
}
