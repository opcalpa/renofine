import type { PlanNote } from '@/components/worker/instructionNumbers';
import type { RoomInstruction, RoomTask } from "./types";

/**
 * Build RoomInstruction[] from already-fetched WorkerView data.
 * Groups flat task list by room.
 */
export function groupWorkerTasksByRoom(
  tasks: Array<{
    id: string;
    title: string;
    description: string | null;
    status: string;
    progress: number;
    checklists: Array<{ id: string; title: string; items: Array<{ id: string; title: string; completed: boolean }> }>;
    photos: Array<{ id: string; url: string; caption: string | null; source?: string }>;
    instructionImages?: Array<{ id: string; url: string; description: string; translatedDescription?: string | null; pins?: Array<{ x: number; y: number }> }>;
    roomId: string | null;
    room: {
      name: string;
      wallColor?: string | null;
      ceilingColor?: string | null;
      trimColor?: string | null;
      wallSpec: unknown;
      floorSpec: unknown;
      ceilingSpec: unknown;
      joinerySpec: unknown;
      dimensions: { area_sqm?: number; ceiling_height_mm?: number } | null;
      ceilingHeightMm: number | null;
      photos?: Array<{ id: string; url: string; caption: string | null; source?: string }>;
      materials?: Array<{ id: string; name: string; quantity: number; unit: string; vendorName: string | null }>;
      planNotes?: PlanNote[];
      wholePlan?: boolean;
    } | null;
    requiresCompletionPhoto?: boolean;
    startDate?: string | null;
    finishDate?: string | null;
  }>
): RoomInstruction[] {
  const map = new Map<string, { room: typeof tasks[0]["room"]; tasks: RoomTask[] }>();

  for (const t of tasks) {
    const key = t.roomId || "__none__";
    if (!map.has(key)) {
      map.set(key, { room: t.room, tasks: [] });
    }
    map.get(key)!.tasks.push({
      id: t.id,
      title: t.title,
      description: t.description,
      status: t.status,
      progress: t.progress,
      checklists: t.checklists,
      photos: t.photos,
      instructionImages: t.instructionImages || [],
      requiresCompletionPhoto: t.requiresCompletionPhoto,
      startDate: t.startDate,
      finishDate: t.finishDate,
    });
  }

  const rooms: RoomInstruction[] = [];
  for (const [key, { room, tasks: rtasks }] of map) {
    const totalItems = rtasks.reduce((sum, t) => sum + t.checklists.reduce((s, cl) => s + cl.items.length, 0), 0);
    const completedItems = rtasks.reduce((sum, t) => sum + t.checklists.reduce((s, cl) => s + cl.items.filter((i) => i.completed).length, 0), 0);
    const completedTasks = rtasks.filter((t) => t.status === "completed").length;

    // Categorize room photos from edge function
    const roomPhotos = room?.photos || [];
    const refPhotos = roomPhotos.filter((p) => p.source !== "worker_progress" && p.source !== "worker_completed");
    const progPhotos = roomPhotos.filter((p) => p.source === "worker_progress");
    const compPhotos = roomPhotos.filter((p) => p.source === "worker_completed");

    rooms.push({
      id: key,
      name: room?.name || "",
      wallColor: room?.wallColor || null,
      ceilingColor: room?.ceilingColor || null,
      trimColor: room?.trimColor || null,
      wallSpec: room?.wallSpec as RoomInstruction["wallSpec"],
      floorSpec: room?.floorSpec as RoomInstruction["floorSpec"],
      ceilingSpec: room?.ceilingSpec as RoomInstruction["ceilingSpec"],
      joinerySpec: room?.joinerySpec as RoomInstruction["joinerySpec"],
      dimensions: room?.dimensions || null,
      referencePhotos: refPhotos,
      progressPhotos: progPhotos,
      completedPhotos: compPhotos,
      tasks: rtasks,
      materials: room?.materials || [],
      planNotes: room?.planNotes || [],
      wholePlan: key === "__none__" && !!room?.wholePlan,
      progress: {
        completed: totalItems > 0 ? completedItems : completedTasks,
        total: totalItems > 0 ? totalItems : rtasks.length,
        fromChecklist: totalItems > 0,
      },
    });
  }

  // Rooms keep the order of their first task, which the server sorts by start
  // date. Sorting by progress moved a room every time work got done.
  return rooms;
}
