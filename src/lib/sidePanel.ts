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

/**
 * The planner's canvas fills the screen down to the zoom buttons in the
 * bottom-right corner, where toasts covered them and swallowed drags. While
 * it is open the toasts go to the top, centred under the top bar (Carl
 * 2026-10-13).
 */
const useToastsAtTopStore = create<{ count: number; add: (n: number) => void }>((set) => ({
  count: 0,
  add: (n) => set((s) => ({ count: Math.max(0, s.count + n) })),
}));

/** Call from a full-screen canvas; toasts sit at the top while it is mounted. */
export function useToastsAtTop(): void {
  const add = useToastsAtTopStore((s) => s.add);
  useEffect(() => {
    add(1);
    return () => add(-1);
  }, [add]);
}

export const useToastsAtTopActive = () => useToastsAtTopStore((s) => s.count > 0);
