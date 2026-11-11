/**
 * The plan the worker's link opens (avskalningen kort 7): the rows of the plan their rooms are on, as
 * get-worker-data sends them, and which room the full-screen plan is opened on. One store, so the
 * planner's canvas (a single store of its own) is mounted once on the page, never once per room card.
 */
import { create } from 'zustand';
import type { ShapeRow } from '@/components/floormap/utils/shapeRow';

interface WorkerPlanState {
  rows: ShapeRow[] | null;
  isOpen: boolean;
  /** The room (rooms.id) the open plan centres on; null = the whole plan (a job without a room). */
  openRoomId: string | null;
  setRows: (rows: ShapeRow[] | null) => void;
  open: (roomId: string | null) => void;
  close: () => void;
}

export const useWorkerPlan = create<WorkerPlanState>((set) => ({
  rows: null,
  isOpen: false,
  openRoomId: null,
  setRows: (rows) => set({ rows }),
  open: (roomId) => set({ isOpen: true, openRoomId: roomId }),
  close: () => set({ isOpen: false, openRoomId: null }),
}));

/** Whether a plan came with the link at all, so a whole-job card can offer to open it. */
export const usePlanExists = () => useWorkerPlan((s) => !!s.rows?.length);

/** Whether the plan holds this room, so its card can offer to open it. */
export const usePlanHasRoom = (roomId: string | null) =>
  useWorkerPlan((s) => !!roomId && !!s.rows?.some((r) => r.shape_type === 'room' && r.room_id === roomId));
