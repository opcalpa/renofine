/**
 * Lager's tree: whether the left dock is open, which rows are folded out, and which row was last
 * asked for (a crumb in "Hör till", a click on the plan), so it scrolls into view.
 * Open is remembered per browser; the rest starts folded every visit.
 */

import { create } from 'zustand';
import { ancestorKeys } from './homeTree';

const OPEN_KEY = 'rf.layersTreeOpen';

const readOpen = () => {
  try {
    return localStorage.getItem(OPEN_KEY) === '1';
  } catch {
    return false;
  }
};

const writeOpen = (open: boolean) => {
  try {
    localStorage.setItem(OPEN_KEY, open ? '1' : '0');
  } catch {
    // Private window: the dock just forgets.
  }
};

interface TreeState {
  open: boolean;
  expanded: string[];
  /** The row to bring into view (and mark), with when it was asked for. */
  focus: { key: string; at: number } | null;
  setOpen: (open: boolean) => void;
  toggle: (key: string) => void;
  /** Fold everything up except the way to `key` (and `key` itself when it has children to show). */
  reveal: (key: string, openSelf?: boolean) => void;
  /** What the control under the pointer does, said at the foot of the tree before the click. */
  hint: string | null;
  setHint: (hint: string | null) => void;
}

export const useTreeStore = create<TreeState>((set) => ({
  open: readOpen(),
  expanded: [],
  focus: null,
  hint: null,
  setHint: (hint) => set({ hint }),
  setOpen: (open) => {
    writeOpen(open);
    set({ open });
  },
  toggle: (key) => set((s) => ({ expanded: s.expanded.includes(key) ? s.expanded.filter((k) => k !== key) : [...s.expanded, key] })),
  reveal: (key, openSelf = false) =>
    set((s) => {
      // Sections the user opened at plan level (the drawings) stay as they were.
      const planLevel = s.expanded.filter((k) => k.startsWith('p/') && !key.startsWith('p/'));
      return { expanded: [...new Set([...planLevel, ...ancestorKeys(key), ...(openSelf ? [key] : [])])], focus: { key, at: Date.now() } };
    }),
}));

/** Open the dock and show `key` (a crumb's row). */
export function openTreeAt(key: string, openSelf = false): void {
  const s = useTreeStore.getState();
  if (!s.open) s.setOpen(true);
  if (key) s.reveal(key, openSelf);
}
