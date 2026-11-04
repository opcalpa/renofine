/**
 * Drawings waiting for "Ladda upp en ritning". Every way a file reaches the
 * planner — dropped on the canvas, sent from Filer, dropped as a folder on the
 * project — hands it here, and DrawingImport takes them one at a time, so each
 * file gets the same question and the same answer as the button.
 */
import { create } from 'zustand';
import type { SheetRole, SheetWhy } from '@/lib/vectorPlan/sheetRole';

/** Which door the drawing came through, for the import events. */
export type DrawingVia = 'button' | 'canvas_drop' | 'files_tab' | 'folder_drop' | 'landing_drop';

/** A sheet of a folder going in after the folder list: which one of how many, and what it is. */
export interface FolderStep {
  n: number;
  of: number;
  role: SheetRole;
  why: SheetWhy;
  /** The base's plan as the folder dialog asked it, when the plan in view already had walls: true = a new plan. */
  inNewPlan?: boolean;
}

export type HandedDrawing = (
  | { kind: 'file'; file: File; at?: { x: number; y: number }; via: DrawingVia }
  | { kind: 'stored'; path: string; name: string; isPdf: boolean; via: DrawingVia }
) & { folder?: FolderStep };

interface DrawingHandoff {
  queue: HandedDrawing[];
  /**
   * Several drawings handed at once (a folder, several files picked or dropped): read and sorted in ONE
   * list first (FolderImportDialog), then queued in its order (drawings-folder-builds-the-twin).
   */
  folder: HandedDrawing[] | null;
  /** Bumped by "Lägg till blad" in Lager: "Ladda upp en ritning" opens. */
  pickerAsked: number;
  /**
   * The folder's sheets that were to go in, by file name, for this session: Lager's "Lägg in" hands
   * one again when the folder stopped before it or it was skipped (a dropped file is not kept on reload).
   */
  sheets: Record<string, HandedDrawing>;
  hand: (drawings: HandedDrawing[]) => void;
  /** Queue drawings as they are, in this order (the folder list's). */
  queueInOrder: (drawings: HandedDrawing[]) => void;
  /** "Lägg in" for a folder's sheet that did not go in: handed again on its own. False when it is not kept. */
  layInAgain: (name: string) => boolean;
  closeFolder: () => void;
  askForDrawing: () => void;
  take: () => HandedDrawing | null;
}

export const useDrawingHandoff = create<DrawingHandoff>((set, get) => ({
  queue: [],
  folder: null,
  pickerAsked: 0,
  sheets: {},
  hand: (drawings) =>
    set((s) => (drawings.length > 1 && !s.folder ? { folder: drawings } : { queue: [...s.queue, ...drawings] })),
  queueInOrder: (drawings) =>
    set((s) => ({
      queue: [...s.queue, ...drawings],
      folder: null,
      sheets: { ...s.sheets, ...Object.fromEntries(drawings.map((d) => [nameOf(d), d])) },
    })),
  layInAgain: (name) => {
    const kept = get().sheets[name];
    if (!kept) return false;
    // On its own now ("Blad 1 av 1"), but still what the folder list said it is: a layer lies on the base.
    set((s) => ({ queue: [...s.queue, { ...kept, folder: kept.folder ? { ...kept.folder, n: 1, of: 1 } : undefined }] }));
    return true;
  },
  closeFolder: () => set({ folder: null }),
  askForDrawing: () => set((s) => ({ pickerAsked: s.pickerAsked + 1 })),
  take: () => {
    const [next, ...rest] = get().queue;
    if (!next) return null;
    set({ queue: rest });
    return next;
  },
}));

/** A handed drawing's file name. */
export const nameOf = (d: HandedDrawing) => (d.kind === 'file' ? d.file.name : d.name);

const DRAWING_EXT = /\.(pdf|png|jpe?g|webp|heic|heif|gif)$/i;

/** A file the planner can read or lay down: a PDF or a picture. */
export const isDrawingFile = (file: { name: string; type?: string }) =>
  file.type === 'application/pdf' || (file.type ?? '').startsWith('image/') || DRAWING_EXT.test(file.name);
