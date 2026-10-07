import { supabase } from "@/integrations/supabase/client";

/**
 * "Betald" is one verb over three storage shapes:
 *   - a task:     tasks.paid_amount + tasks.payment_status
 *   - a purchase: materials.paid_amount + materials.status + materials.paid_date
 *   - an order:   purchase_orders.paid_at, set once every line in it is paid
 *                 (that is what the overview's "Att betala" reads).
 * Every write returns a snapshot of what it overwrote, so the caller can undo.
 */

export interface PaymentTarget {
  kind: "task" | "material";
  id: string;
  /** What "paid in full" means for this row. */
  amount: number;
  purchaseOrderId?: string;
}

interface TaskSnap { id: string; paid_amount: number | null; payment_status: string | null }
interface MaterialSnap { id: string; paid_amount: number | null; status: string | null; paid_date: string | null }
interface OrderSnap { id: string; paid_at: string | null }

export interface PaymentSnapshot {
  tasks: TaskSnap[];
  materials: MaterialSnap[];
  orders: OrderSnap[];
}

const CONCURRENCY = 10;

async function runLimited<T>(items: T[], fn: (item: T) => PromiseLike<{ error: unknown }>): Promise<void> {
  for (let i = 0; i < items.length; i += CONCURRENCY) {
    const results = await Promise.all(items.slice(i, i + CONCURRENCY).map(fn));
    const failed = results.find((r) => r.error);
    if (failed) throw failed.error;
  }
}

async function takeSnapshot(targets: PaymentTarget[]): Promise<PaymentSnapshot> {
  const taskIds = targets.filter((t) => t.kind === "task").map((t) => t.id);
  const materialIds = targets.filter((t) => t.kind === "material").map((t) => t.id);
  const orderIds = [...new Set(targets.map((t) => t.purchaseOrderId).filter((id): id is string => !!id))];

  const [tasks, materials, orders] = await Promise.all([
    taskIds.length
      ? supabase.from("tasks").select("id, paid_amount, payment_status").in("id", taskIds)
      : Promise.resolve({ data: [], error: null }),
    materialIds.length
      ? supabase.from("materials").select("id, paid_amount, status, paid_date").in("id", materialIds)
      : Promise.resolve({ data: [], error: null }),
    orderIds.length
      ? supabase.from("purchase_orders").select("id, paid_at").in("id", orderIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const error = tasks.error || materials.error || orders.error;
  if (error) throw error;
  return {
    tasks: (tasks.data ?? []) as TaskSnap[],
    materials: (materials.data ?? []) as MaterialSnap[],
    orders: (orders.data ?? []) as OrderSnap[],
  };
}

/** Orders whose every line is now paid get paid_at; the rest are left alone. */
async function settleOrders(orderIds: string[], paidDate: string): Promise<void> {
  if (orderIds.length === 0) return;
  const { data, error } = await supabase
    .from("materials")
    .select("purchase_order_id, status")
    .in("purchase_order_id", orderIds);
  if (error) throw error;
  const open = new Set(
    (data ?? []).filter((l) => l.status !== "paid" && l.status !== "declined").map((l) => l.purchase_order_id)
  );
  const settled = orderIds.filter((id) => !open.has(id));
  if (settled.length === 0) return;
  const { error: upErr } = await supabase
    .from("purchase_orders")
    .update({ paid_at: new Date(paidDate).toISOString() })
    .in("id", settled)
    .is("paid_at", null);
  if (upErr) throw upErr;
}

function orderIdsOf(targets: PaymentTarget[]): string[] {
  return [...new Set(targets.map((t) => t.purchaseOrderId).filter((id): id is string => !!id))];
}

/** paidDate is YYYY-MM-DD — ROT follows the payment year, so it is asked, not assumed. */
export async function markPaid(targets: PaymentTarget[], paidDate: string): Promise<PaymentSnapshot> {
  const snapshot = await takeSnapshot(targets);
  await runLimited(targets, (t) =>
    t.kind === "task"
      ? supabase.from("tasks").update({ paid_amount: t.amount, payment_status: "paid" }).eq("id", t.id)
      : supabase
          .from("materials")
          .update({ paid_amount: t.amount, status: "paid", paid_date: paidDate })
          .eq("id", t.id)
  );
  await settleOrders(orderIdsOf(targets), paidDate);
  return snapshot;
}

export async function markPartiallyPaid(
  target: PaymentTarget,
  amount: number,
  paidDate: string
): Promise<PaymentSnapshot> {
  const snapshot = await takeSnapshot([target]);
  const { error } =
    target.kind === "task"
      ? await supabase
          .from("tasks")
          .update({ paid_amount: amount, payment_status: "partially_paid" })
          .eq("id", target.id)
      : await supabase.from("materials").update({ paid_amount: amount, paid_date: paidDate }).eq("id", target.id);
  if (error) throw error;
  return snapshot;
}

export async function markUnpaid(targets: PaymentTarget[]): Promise<PaymentSnapshot> {
  const snapshot = await takeSnapshot(targets);
  await runLimited(snapshot.tasks, (s) =>
    supabase.from("tasks").update({ paid_amount: 0, payment_status: "not_paid" }).eq("id", s.id)
  );
  // A paid purchase falls back to invoiced; any other status is left as it was.
  await runLimited(snapshot.materials, (s) =>
    supabase
      .from("materials")
      .update({ paid_amount: 0, paid_date: null, status: s.status === "paid" ? "billed" : s.status })
      .eq("id", s.id)
  );
  const orderIds = orderIdsOf(targets);
  if (orderIds.length) {
    const { error } = await supabase.from("purchase_orders").update({ paid_at: null }).in("id", orderIds);
    if (error) throw error;
  }
  return snapshot;
}

/** Purchases only: a rejected or voided invoice stops consuming budget. */
export async function markDeclined(targets: PaymentTarget[]): Promise<PaymentSnapshot> {
  const purchases = targets.filter((t) => t.kind === "material");
  const snapshot = await takeSnapshot(purchases);
  await runLimited(purchases, (t) =>
    supabase.from("materials").update({ status: "declined", paid_amount: 0, paid_date: null }).eq("id", t.id)
  );
  return snapshot;
}

export async function restorePayments(snapshot: PaymentSnapshot): Promise<void> {
  await runLimited(snapshot.tasks, (s) =>
    supabase.from("tasks").update({ paid_amount: s.paid_amount, payment_status: s.payment_status }).eq("id", s.id)
  );
  await runLimited(snapshot.materials, (s) =>
    supabase
      .from("materials")
      .update({ paid_amount: s.paid_amount, status: s.status, paid_date: s.paid_date })
      .eq("id", s.id)
  );
  await runLimited(snapshot.orders, (s) =>
    supabase.from("purchase_orders").update({ paid_at: s.paid_at }).eq("id", s.id)
  );
}
