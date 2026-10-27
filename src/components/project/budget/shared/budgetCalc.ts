// Cost-calculation helpers extracted from BudgetTab.tsx. Both roles compute the
// same row totals; only the display differs.

import type { BudgetRow } from "./types";

export function computeTaskEstimatedCost(
  task: {
    estimated_hours?: number | null;
    hourly_rate?: number | null;
    labor_cost_percent?: number | null;
    subcontractor_cost?: number | null;
    material_estimate?: number | null;
  },
  defaultLaborCostPercent: number,
  plannedMaterialCost?: number,
): number {
  const laborTotal = (task.estimated_hours || 0) * (task.hourly_rate || 0);
  const laborCost = laborTotal * ((task.labor_cost_percent ?? defaultLaborCostPercent) / 100);
  const ueCost = task.subcontractor_cost || 0;
  // Planned materials (from materials table) take priority; fall back to flat estimate for
  // tasks that predate the migration or were saved without creating materials rows.
  const materialCost = (plannedMaterialCost != null && plannedMaterialCost > 0)
    ? plannedMaterialCost
    : (task.material_estimate || 0);
  return laborCost + ueCost + materialCost;
}

/** Labor-only estimated cost for P&L view where materials are separate rows */
export function computeTaskLaborCost(
  task: {
    estimated_hours?: number | null;
    hourly_rate?: number | null;
    labor_cost_percent?: number | null;
    subcontractor_cost?: number | null;
  },
  defaultLaborCostPercent: number,
): number {
  const laborTotal = (task.estimated_hours || 0) * (task.hourly_rate || 0);
  const laborCost = laborTotal * ((task.labor_cost_percent ?? defaultLaborCostPercent) / 100);
  const ueCost = task.subcontractor_cost || 0;
  return laborCost + ueCost;
}

export const getEffectiveCost = (row: BudgetRow): number =>
  row.paid > 0 ? row.paid : row.estimatedCost;

export function computeMaterialBudget(
  task: { material_estimate?: number | null },
  plannedMaterialCost?: number,
): number {
  // Planned materials (from materials table) take priority; fall back to flat estimate.
  if (plannedMaterialCost != null && plannedMaterialCost > 0) return plannedMaterialCost;
  return task.material_estimate || 0;
}

// ---------------------------------------------------------------------------
// Ekonomins fem ord (beslut 27 okt § 6): Kundpris, Kostnad, Vinst, Marginal,
// Påslag. One formula each, here, read by Planering, Budget and the overview
// so the same task shows the same Vinst everywhere. Builder amounts, ex moms.
// ---------------------------------------------------------------------------

/** One material (or UE) line on a task, as the materials table holds it. */
export interface MaterialCostLine {
  id: string;
  status?: string | null;
  amount: number;
  sourceMaterialId?: string | null;
  excludeFromBudget?: boolean | null;
}

/**
 * The task's material cost: a planned line counts until something is bought
 * against it, then the purchase counts instead. Declined purchases and lines
 * kept out of the budget count for nothing. No lines at all → the flat
 * material estimate the task was saved with.
 */
export function materialCost(lines: MaterialCostLine[], materialEstimate?: number | null): number {
  const counted = lines.filter((l) => !l.excludeFromBudget && l.status !== "declined");
  if (counted.length === 0) return materialEstimate || 0;
  const bought = new Set(
    counted.filter((l) => l.status !== "planned" && l.sourceMaterialId).map((l) => l.sourceMaterialId as string),
  );
  return counted.reduce((sum, l) => (l.status === "planned" && bought.has(l.id) ? sum : sum + (l.amount || 0)), 0);
}

export interface TaskEconomyInput {
  /** Kundpris ex moms, as the task stores it. */
  budget?: number | null;
  estimated_hours?: number | null;
  hourly_rate?: number | null;
  labor_cost_percent?: number | null;
  subcontractor_cost?: number | null;
  /** The cost the builder registered by hand; replaces the estimate when set. */
  paid_amount?: number | null;
}

/** Fast pris: a customer price with no hours, rate or UE behind it — hours × rate does not apply. */
export function isFixedPrice(task: TaskEconomyInput): boolean {
  return !task.estimated_hours && !task.hourly_rate && !task.subcontractor_cost && (task.budget || 0) > 0;
}

/** Kundpris: what the customer pays for the task, ex moms. */
export function customerPrice(task: TaskEconomyInput): number {
  return task.budget || 0;
}

/**
 * Kostnad: what the firm pays — the labour's cost share + UE + material. A
 * fixed-price task's labour is the price less its material. A cost the
 * builder typed in replaces the estimate.
 */
export function taskCost(task: TaskEconomyInput, defaultLaborCostPercent: number, material: number): number {
  if ((task.paid_amount || 0) > 0) return task.paid_amount as number;
  const costShare = (task.labor_cost_percent ?? defaultLaborCostPercent) / 100;
  const labourPrice = isFixedPrice(task)
    ? Math.max(0, customerPrice(task) - material)
    : (task.estimated_hours || 0) * (task.hourly_rate || 0);
  return labourPrice * costShare + (task.subcontractor_cost || 0) + material;
}

/** Vinst: kundpris − kostnad, in kronor. Material counts. */
export function taskProfit(task: TaskEconomyInput, defaultLaborCostPercent: number, material: number): number {
  return customerPrice(task) - taskCost(task, defaultLaborCostPercent, material);
}

/** Marginal: vinst / kundpris, in whole percent. No price → 0. */
export function marginPercent(profit: number, price: number): number {
  return price > 0 ? Math.round((profit / price) * 100) : 0;
}

/** Påslag is a percentage, never a sum and never blank: "0 %". */
export function formatMarkup(percent?: number | null): string {
  const p = percent || 0;
  return `${Number.isInteger(p) ? p : p.toFixed(1).replace(".", ",")} %`;
}

/** A materials-table row as Planering and Budget both fetch it. */
export interface TaskMaterialRow {
  id: string;
  task_id?: string | null;
  status?: string | null;
  price_total?: number | null;
  quantity?: number | null;
  price_per_unit?: number | null;
  source_material_id?: string | null;
  exclude_from_budget?: boolean | null;
}

export interface TaskEconomy {
  price: number;
  material: number;
  cost: number;
  profit: number;
  margin: number;
  fixedPrice: boolean;
}

/**
 * The five words for one task, from the task and the project's material rows.
 * The one entry point Planering, Budget and the overview call.
 */
export function taskEconomy(
  task: TaskEconomyInput & { id: string; material_estimate?: number | null },
  materialRows: TaskMaterialRow[],
  defaultLaborCostPercent: number,
): TaskEconomy {
  const lines: MaterialCostLine[] = materialRows
    .filter((m) => m.task_id === task.id)
    .map((m) => ({
      id: m.id,
      status: m.status,
      amount: m.price_total ?? Math.round((m.quantity || 0) * (m.price_per_unit || 0)),
      sourceMaterialId: m.source_material_id,
      excludeFromBudget: m.exclude_from_budget,
    }));
  const material = materialCost(lines, task.material_estimate);
  const price = customerPrice(task);
  const cost = taskCost(task, defaultLaborCostPercent, material);
  const profit = price - cost;
  return { price, material, cost, profit, margin: marginPercent(profit, price), fixedPrice: isFixedPrice(task) };
}
