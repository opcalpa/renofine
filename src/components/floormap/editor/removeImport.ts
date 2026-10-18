/**
 * Take everything one import added off the plan, as one Ångra step: its shapes,
 * and the floor zones it laid in rooms that stay. Shared by the Lager panel's
 * "Ta bort allt" and by importing the same drawing again ("Ersätt").
 */
import { useFloorMapStore } from '../store';
import { commit, transaction } from './core/executor';
import { makeUpdatePatch, type Patch } from './core/patches';
import type { ImportOnPlan } from './importMerge';

export function removeImportFromPlan(imp: ImportOnPlan, label: string): void {
  const all = useFloorMapStore.getState().shapes;
  const going = new Set(imp.shapeIds);
  const patches: Patch[] = all.filter((s) => going.has(s.id)).map((shape) => ({ op: 'remove' as const, shape }));
  for (const room of all) {
    if (going.has(room.id) || !imp.zoneRooms.includes(room.id)) continue;
    patches.push(makeUpdatePatch(room, { floorZones: (room.floorZones ?? []).filter((z) => z.importId !== imp.importId) }));
  }
  transaction(label, () => commit(label, patches));
  useFloorMapStore.getState().clearSelection();
}
