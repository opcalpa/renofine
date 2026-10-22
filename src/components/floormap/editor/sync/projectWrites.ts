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

export const writesToProject = (): boolean => !isPlannerHome();
