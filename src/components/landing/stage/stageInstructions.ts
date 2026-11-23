import { useFloorMapStore } from "@/components/floormap/store";

/**
 * The scene shows what a work instruction looks like on the drawing (scenen-visar-instruktioner, 16 nov). The
 * example carries its own, one in every room, since 23 nov (migration 20261123100000): the scene only turns them on,
 * in this page and without writing (EditorCanvas `scratch`), once per plan so the icon beside the views can turn
 * them off again.
 */
const switchedOn = new Set<string>();

/** Turns the loaded example's instructions on, once per plan. */
export function showStageInstructions(): boolean {
  const store = useFloorMapStore.getState();
  const planId = store.currentPlanId;
  if (!planId) return false;
  if (!store.shapes.some((s) => s.notes?.trim() && (!s.planId || s.planId === planId))) return false;
  const plan = store.plans.find((p) => p.id === planId);
  if (plan && !switchedOn.has(plan.id) && !plan.viewSettings?.instructions) {
    switchedOn.add(plan.id);
    store.updatePlan(plan.id, { viewSettings: { ...plan.viewSettings, instructions: true } });
  }
  return true;
}
