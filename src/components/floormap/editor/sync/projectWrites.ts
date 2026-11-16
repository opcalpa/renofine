/**
 * Whether the planner may write to the project's tables (demo-saves-hit-rls-2026-10-21).
 *
 * The demo lives in the visitor's browser (demoDraft.ts): a guest owns no project,
 * so RLS refuses every write. Trying anyway sent a refused request for each placed
 * object, floor pick and room edit, and showed the guest red "sparades inte" toasts
 * for a fault that was not theirs. Every helper that writes from the planner to
 * rooms, room_items or floor_map_shapes asks here first; signed-in projects are
 * untouched (FloorMapEditor says which planner is on screen).
 */
import { isPlannerHome } from './plannerHomeEvents';

let scratchHolders = 0;

/**
 * A canvas that changes only the page (EditorCanvas `scratch`, the landing page's scene) writes nothing either.
 * The scene is not the demo planner, so the room sync sent each visitor's room measures to the example (16 nov).
 * Counted, so the scene holds it across its views while the plan's canvas comes and goes.
 */
export function holdScratch(): () => void {
  scratchHolders += 1;
  return () => {
    scratchHolders = Math.max(0, scratchHolders - 1);
  };
}

export const writesToProject = (): boolean => !isPlannerHome() && scratchHolders === 0;
