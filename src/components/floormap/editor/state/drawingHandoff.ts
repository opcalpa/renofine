/**
 * Drawings waiting for "Ladda upp en ritning". Every way a file reaches the
 * planner — dropped on the canvas, sent from Filer, dropped as a folder on the
 * project — hands it here, and DrawingImport takes them one at a time, so each
 * file gets the same question and the same answer as the button.
 */
import { create } from 'zustand';

/** Which door the drawing came through, for the import events. */
export type DrawingVia = 'button' | 'canvas_drop' | 'files_tab' | 'folder_drop';

export type HandedDrawing =
  | { kind: 'file'; file: File; at?: { x: number; y: number }; via: DrawingVia }
  | { kind: 'stored'; path: string; name: string; isPdf: boolean; via: DrawingVia };

interface DrawingHandoff {
  queue: HandedDrawing[];
  hand: (drawings: HandedDrawing[]) => void;
  take: () => HandedDrawing | null;
}

export const useDrawingHandoff = create<DrawingHandoff>((set, get) => ({
  queue: [],
  hand: (drawings) => set((s) => ({ queue: [...s.queue, ...drawings] })),
  take: () => {
    const [next, ...rest] = get().queue;
    if (!next) return null;
    set({ queue: rest });
    return next;
  },
}));

const DRAWING_EXT = /\.(pdf|png|jpe?g|webp|heic|heif|gif)$/i;

/** A file the planner can read or lay down: a PDF or a picture. */
export const isDrawingFile = (file: { name: string; type?: string }) =>
  file.type === 'application/pdf' || (file.type ?? '').startsWith('image/') || DRAWING_EXT.test(file.name);
