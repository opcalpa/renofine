import type { TFunction } from "i18next";
import { useFloorMapStore } from "@/components/floormap/store";

/**
 * The scene shows what a work instruction looks like on the drawing: three notes on the example's
 * objects, in the margin on the plan and beside the wall in the wall view (scenen-visar-instruktioner, 16 nov).
 * They live only in this page: the example in the database carries none, so the app's demo and its
 * tests stay as they are, and the scene writes nothing (EditorCanvas `scratch`).
 */
const NOTES: { name: string; key: string; fallback: string }[] = [
  { name: "Kylskåp", key: "landingStage.notes.fridge", fallback: "Eluttag bakom kylen, 300 mm över golv." },
  { name: "Dusch", key: "landingStage.notes.shower", fallback: "Golvbrunnen flyttas till hörnet. Fall mot brunnen." },
  { name: "Handfat", key: "landingStage.notes.basin", fallback: "Kommoden hängs på 850 mm. Blandaren i väggen." },
];

/** Plans whose notes the scene has turned on: once, so the icon beside the views can turn them off again. */
const switchedOn = new Set<string>();

/** Writes the notes once on the loaded example and turns the notes on, without touching the database. */
export function dressStageInstructions(t: TFunction): boolean {
  const store = useFloorMapStore.getState();
  if (!store.currentPlanId) return false;
  let found = 0;
  for (const note of NOTES) {
    const shape = store.shapes.find((s) => s.name === note.name && (!s.planId || s.planId === store.currentPlanId));
    if (!shape) continue;
    found += 1;
    if (!shape.notes) store.updateShape(shape.id, { notes: t(note.key, note.fallback) });
  }
  if (found === 0) return false;
  const plan = store.plans.find((p) => p.id === store.currentPlanId);
  if (plan && !switchedOn.has(plan.id) && !plan.viewSettings?.instructions) {
    switchedOn.add(plan.id);
    store.updatePlan(plan.id, { viewSettings: { ...plan.viewSettings, instructions: true } });
  }
  return true;
}
