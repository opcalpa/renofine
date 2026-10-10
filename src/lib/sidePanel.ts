/**
 * How many right-hand side panels are open (Objektdetaljer, Väggdetaljer).
 * The toaster reads it to keep its toasts off the panel's footer buttons.
 */

import { useEffect } from 'react';
import { create } from 'zustand';

const useSidePanelStore = create<{ count: number; add: (n: number) => void }>((set) => ({
  count: 0,
  add: (n) => set((s) => ({ count: Math.max(0, s.count + n) })),
}));

/** Call from a panel with whether it is showing; it registers while true. */
export function useSidePanel(open: boolean): void {
  const add = useSidePanelStore((s) => s.add);
  useEffect(() => {
    if (!open) return;
    add(1);
    return () => add(-1);
  }, [open, add]);
}

export const useSidePanelOpen = () => useSidePanelStore((s) => s.count > 0);
