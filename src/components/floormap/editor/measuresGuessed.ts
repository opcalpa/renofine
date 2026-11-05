/**
 * A picture with no size on it is laid in at a guessed scale (picturePlan GUESSED_SHEET_WIDTH_MM or
 * typical room sizes). Its areas then look measured but are not: "Vardagsrum 59,0 m²" from a 15 m guess
 * (blind review 4 nov). The plan remembers that its measures are guessed until the person gives the
 * home's area or sets the scale, and the legend says so (beslut 5 nov: räknandet syns, aldrig påhittade
 * siffror).
 */

import { useFloorMapStore } from '../store';
import { updatePlanInDB } from '../utils/plans';
import { isPlannerHome } from './sync/plannerHomeEvents';

export function markMeasuresGuessed(guessed: boolean): void {
  const store = useFloorMapStore.getState();
  const planId = store.currentPlanId;
  const plan = store.plans.find((p) => p.id === planId);
  if (!planId || !plan || !!plan.viewSettings?.measuresGuessed === guessed) return;
  const viewSettings = { ...plan.viewSettings, measuresGuessed: guessed || undefined };
  store.updatePlan(planId, { viewSettings });
  if (!isPlannerHome()) void updatePlanInDB(planId, { viewSettings }, { quiet: true });
}

export function useMeasuresGuessed(): boolean {
  return useFloorMapStore((s) => !!s.plans.find((p) => p.id === s.currentPlanId)?.viewSettings?.measuresGuessed);
}

/** The home's area as typed ("112", "112,5 m²"); null when it is no home's. */
export function typedM2(value: string): number | null {
  const n = Number(value.replace(/m²|m2/giu, '').replace(',', '.').trim());
  return Number.isFinite(n) && n >= 15 && n <= 1000 ? n : null;
}
