import { useCallback, useMemo, useState } from "react";
import type { PaymentTarget } from "@/services/budgetPaymentService";
import type { BudgetRow, DisplayRow } from "./types";

/**
 * Selection for the budget's payment verbs. Off until the user turns it on
 * (no always-visible checkboxes). Only rows that can be paid are selectable:
 * work rows and purchase lines. A purchase-order header selects its lines;
 * material budget posts are plans, not bills, and never take a payment.
 */

export function isPayable(row: BudgetRow): boolean {
  if (row.id.startsWith("__")) return false;
  if ((row as DisplayRow).isPoHeader) return false;
  return row.type === "task" || row.type === "purchase";
}

export function toPaymentTarget(row: BudgetRow): PaymentTarget {
  if (row.type === "task") {
    return { kind: "task", id: row.id, amount: row.budget > 0 ? row.budget : row.estimatedCost };
  }
  return { kind: "material", id: row.id, amount: row.estimatedCost, purchaseOrderId: row.purchaseOrderId };
}

export type CheckState = boolean | "indeterminate";

export function useBudgetSelection(pool: BudgetRow[]) {
  const [active, setActive] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const payable = useMemo(() => pool.filter(isPayable), [pool]);
  const byId = useMemo(() => new Map(payable.map((r) => [r.id, r])), [payable]);

  const linesOf = useCallback(
    (row: BudgetRow): BudgetRow[] =>
      (row as DisplayRow).isPoHeader
        ? payable.filter((r) => r.purchaseOrderId === row.purchaseOrderId)
        : isPayable(row)
          ? [row]
          : [],
    [payable]
  );

  const stateOf = useCallback(
    (ids: string[]): CheckState => {
      if (ids.length === 0) return false;
      const n = ids.filter((id) => selected.has(id)).length;
      return n === 0 ? false : n === ids.length ? true : "indeterminate";
    },
    [selected]
  );

  const rowState = useCallback((row: BudgetRow) => stateOf(linesOf(row).map((r) => r.id)), [linesOf, stateOf]);
  const allState = stateOf(payable.map((r) => r.id));

  const setMany = useCallback((ids: string[], on: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }, []);

  const toggleRow = useCallback(
    (row: BudgetRow) => {
      const ids = linesOf(row).map((r) => r.id);
      setMany(ids, stateOf(ids) !== true);
    },
    [linesOf, setMany, stateOf]
  );

  const toggleAll = useCallback(
    () => setMany(payable.map((r) => r.id), allState !== true),
    [allState, payable, setMany]
  );

  const clear = useCallback(() => setSelected(new Set()), []);
  const stop = useCallback(() => {
    setActive(false);
    setSelected(new Set());
  }, []);

  // Rows that filtered out after being selected drop out of the selection.
  const selectedRows = useMemo(
    () => [...selected].map((id) => byId.get(id)).filter((r): r is BudgetRow => !!r),
    [selected, byId]
  );

  return {
    active,
    start: () => setActive(true),
    stop,
    clear,
    linesOf,
    rowState,
    allState,
    toggleRow,
    toggleAll,
    selectedRows,
  };
}
