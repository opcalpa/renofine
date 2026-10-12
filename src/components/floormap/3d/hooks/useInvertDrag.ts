import { create } from 'zustand';

const KEY = 'renofine.3dInvertDrag';

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

interface InvertDragState {
  /** Drag turns the view the other way, in the overview and when walking. */
  inverted: boolean;
  toggle: () => void;
}

/** A per-viewer preference, remembered in this browser. Read with getState() in pointer handlers. */
export const useInvertDrag = create<InvertDragState>((set, get) => ({
  inverted: read(),
  toggle: () => {
    const inverted = !get().inverted;
    try {
      localStorage.setItem(KEY, inverted ? '1' : '0');
    } catch {
      // Private window or blocked storage: the choice lasts this session.
    }
    set({ inverted });
  },
}));

/** −1 when inverted, else 1: multiply a dragged distance by it. */
export const dragSign = () => (useInvertDrag.getState().inverted ? -1 : 1);
