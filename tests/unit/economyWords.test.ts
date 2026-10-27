/**
 * Ekonomins fem ord (beslut 27 okt § 6): Kundpris, Kostnad, Vinst, Marginal, Påslag — one formula each in
 * budget/shared/budgetCalc.ts. Planering and Budget both call taskProfit, so the same demo task shows the same
 * Vinst in both tabs, material included (planned until bought, then the purchase).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  customerPrice,
  formatMarkup,
  isFixedPrice,
  marginPercent,
  materialCost,
  taskCost,
  taskEconomy,
  taskProfit,
} from '@/components/project/budget/shared/budgetCalc';

// The demo's "Bänkskiva och stänkskydd": 18 h × 550, cost share 65 %, UE 8 613, kundpris 22 000.
const countertop = { id: 't8', budget: 22000, estimated_hours: 18, hourly_rate: 550, labor_cost_percent: 65, subcontractor_cost: 8613, material_estimate: null, paid_amount: null };
// Its two planned materials as the materials table holds them: Ekbacken 1 795 and the backsplash tiles 3 × 399.
const countertopRows = [
  { id: 'm1', task_id: 't8', status: 'planned', price_total: 1795, quantity: 1, price_per_unit: 1795, source_material_id: null, exclude_from_budget: false },
  { id: 'm2', task_id: 't8', status: 'planned', price_total: 1197, quantity: 3, price_per_unit: 399, source_material_id: null, exclude_from_budget: false },
];

test('Kostnad = labour cost share + UE + material; Vinst = kundpris − kostnad', () => {
  const mat = materialCost(countertopRows.map((m) => ({ id: m.id, status: m.status, amount: m.price_total })), null);
  assert.equal(mat, 2992);
  assert.equal(taskCost(countertop, 50, mat), 18 * 550 * 0.65 + 8613 + 2992);
  assert.equal(taskProfit(countertop, 50, mat), 22000 - (6435 + 8613 + 2992));
  assert.equal(customerPrice(countertop), 22000);
});

test('the same demo task shows the same Vinst in Planering and Budget, material included', () => {
  // Planering fetches every material of the project; Budget fetches those in the budget and, apart, the ones
  // kept out. Both hand them to taskEconomy, which reads only this task's lines.
  const other = { id: 'o', task_id: 't9', status: 'planned', price_total: 5000, source_material_id: null, exclude_from_budget: false };
  const kept = { id: 'k', task_id: 't8', status: 'paid', price_total: 700, source_material_id: null, exclude_from_budget: true };
  const planering = taskEconomy(countertop, [...countertopRows, other, kept], 50);
  const budget = taskEconomy(countertop, countertopRows, 50);
  assert.equal(planering.profit, budget.profit);
  assert.equal(budget.profit, 22000 - (6435 + 8613 + 2992));
  assert.equal(budget.cost, 6435 + 8613 + 2992);
  assert.equal(budget.margin, Math.round((budget.profit / 22000) * 100));
});

test('material counts planned until bought, then the purchase; declined and excluded lines count nothing', () => {
  const lines = [
    { id: 'p1', status: 'planned', amount: 1000 },
    { id: 'b1', status: 'ordered', amount: 1200, sourceMaterialId: 'p1' },
    { id: 'p2', status: 'planned', amount: 500 },
    { id: 'x', status: 'declined', amount: 9999, sourceMaterialId: 'p2' },
    { id: 'e', status: 'paid', amount: 300, excludeFromBudget: true },
    { id: 'd', status: 'paid', amount: 4403 },
  ];
  assert.equal(materialCost(lines, 0), 1200 + 500 + 4403);
  assert.equal(materialCost([], 750), 750);
  assert.equal(materialCost([], null), 0);
});

test('fast pris: no hours, rate or UE — the labour is the price less its material', () => {
  const ata = { budget: 3840, labor_cost_percent: 65 };
  assert.equal(isFixedPrice(ata), true);
  assert.equal(taskCost(ata, 50, 0), 3840 * 0.65);
  assert.equal(Math.round(taskProfit(ata, 50, 0)), 1344);
  assert.equal(taskCost(ata, 50, 840), (3840 - 840) * 0.65 + 840);
  assert.equal(isFixedPrice({ budget: 0 }), false);
  assert.equal(isFixedPrice({ budget: 1000, estimated_hours: 2 }), false);
});

test('a cost the builder typed in replaces the estimate', () => {
  assert.equal(taskCost({ ...countertop, paid_amount: 15000 }, 50, 2992), 15000);
  assert.equal(taskProfit({ ...countertop, paid_amount: 15000 }, 50, 2992), 7000);
});

test('Marginal is vinst / kundpris in whole percent; Påslag is never blank', () => {
  assert.equal(marginPercent(2200, 22000), 10);
  assert.equal(marginPercent(-500, 0), 0);
  assert.equal(formatMarkup(0), '0 %');
  assert.equal(formatMarkup(null), '0 %');
  assert.equal(formatMarkup(15), '15 %');
  assert.equal(formatMarkup(12.5), '12,5 %');
});

test('the default cost share applies when the task has none', () => {
  assert.equal(taskCost({ budget: 1000, estimated_hours: 2, hourly_rate: 500 }, 50, 0), 500);
});
