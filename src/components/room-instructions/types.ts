import type { PlanNote } from "@/components/worker/instructionNumbers";

export interface ChecklistItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface Checklist {
  id: string;
  title: string;
  items: ChecklistItem[];
}

export interface Photo {
  id: string;
  url: string;
  caption: string | null;
  source?: string;
}

export interface WallSpec {
  main_color?: string;
  accent_wall_color?: string;
  has_accent_wall?: boolean;
  treatments?: string[];
}

export interface FloorSpec {
  material?: string;
  specification?: string;
  treatments?: string[];
  skirting_type?: string;
  skirting_color?: string;
}

export interface CeilingSpec {
  color?: string;
  material?: string;
  molding_type?: string;
}

export interface JoinerySpec {
  door_type?: string;
  trim_type?: string;
}

export interface RoomTask {
  id: string;
  title: string;
  description: string | null;
  status: string;
  progress: number;
  checklists: Checklist[];
  photos: Photo[];
  instructionImages: Array<{ id: string; url: string; description: string; translatedDescription?: string | null; pins?: Array<{ x: number; y: number }> }>;
  requiresCompletionPhoto?: boolean;
  startDate?: string | null;
  finishDate?: string | null;
}

export interface RoomMaterial {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  vendorName: string | null;
}

export interface FloorPlanShape {
  id: string;
  roomId: string | null;
  points: Array<{ x: number; y: number }>;
  color: string;
  strokeColor: string;
  name: string | null;
}

export interface RoomInstruction {
  id: string;
  name: string;
  wallColor: string | null;
  ceilingColor: string | null;
  trimColor: string | null;
  wallSpec: WallSpec | null;
  floorSpec: FloorSpec | null;
  ceilingSpec: CeilingSpec | null;
  joinerySpec: JoinerySpec | null;
  dimensions: { area_sqm?: number; ceiling_height_mm?: number } | null;
  referencePhotos: Photo[];
  progressPhotos: Photo[];
  completedPhotos: Photo[];
  tasks: RoomTask[];
  materials: RoomMaterial[];
  /** The room's and its walls' instructions from the drawing. */
  planNotes?: PlanNote[];
  /** The tasks without a room are the whole job: their card shows the whole plan. */
  wholePlan?: boolean;
  /** fromChecklist: counted from ticked checklist items; otherwise from finished jobs, and not shown as a bar. */
  progress: { completed: number; total: number; fromChecklist?: boolean };
}
