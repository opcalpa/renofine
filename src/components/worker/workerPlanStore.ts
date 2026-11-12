/**
 * The plan the worker's link opens (avskalningen kort 7): the rows of the plan their rooms are on, as
 * get-worker-data sends them, and which room the full-screen plan is opened on. One store, so the
 * planner's canvas (a single store of its own) is mounted once on the page, never once per room card.
 */
import { create } from 'zustand';
import type { ShapeRow } from '@/components/floormap/utils/shapeRow';

/** A numbered instruction to mark on the open plan: an object by its shape id, or a spot along a wall. */
export interface PlanNumber {
  id: string;
  n: number;
  wallId?: string;
  /** Where the object stands on the plan, in mm, as the mini map draws it. */
  x?: number;
  y?: number;
  /** mm from the wall's start to the middle of the object on it. */
  along?: number;
}

interface WorkerPlanState {
  rows: ShapeRow[] | null;
  isOpen: boolean;
  /** The room (rooms.id) the open plan centres on; null = the whole plan (a job without a room). */
  openRoomId: string | null;
  /** The same numbers the card's list under the mini map has. */
  numbers: PlanNumber[];
  setRows: (rows: ShapeRow[] | null) => void;
  open: (roomId: string | null, numbers?: PlanNumber[]) => void;
  close: () => void;
}

export const useWorkerPlan = create<WorkerPlanState>((set) => ({
  rows: null,
  isOpen: false,
  openRoomId: null,
  numbers: [],
  setRows: (rows) => set({ rows }),
  open: (roomId, numbers = []) => set({ isOpen: true, openRoomId: roomId, numbers }),
  close: () => set({ isOpen: false, openRoomId: null, numbers: [] }),
}));

/** Whether a plan came with the link at all, so a whole-job card can offer to open it. */
export const usePlanExists = () => useWorkerPlan((s) => !!s.rows?.length);

/** Whether the plan holds this room, so its card can offer to open it. */
export const usePlanHasRoom = (roomId: string | null) =>
  useWorkerPlan((s) => !!roomId && !!s.rows?.some((r) => r.shape_type === 'room' && r.room_id === roomId));
