/**
 * How many right-hand side panels are open (Objektdetaljer, Väggdetaljer).
 * The toaster reads it to keep its toasts off the panel's footer buttons.
 */

import { useCallback, useEffect, useRef } from 'react';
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
 * How wide the planner's details panels are on screen, px (0 when none is open, or on a phone
 * where a panel covers the whole screen). The panels lie OVER the canvas like a CAD side panel,
 * so the canvas never moves when one opens (blind review 22 okt); what sits in the canvas's
 * right-hand corner (zoom, layers, Renaida's bubble) keeps clear of it through the CSS variable
 * `--rf-panel-w` on the document, and the camera reads the number to keep the chosen thing beside
 * the panel instead of under it.
 */
const usePanelInsetStore = create<{ px: number }>(() => ({ px: 0 }));

export function setPanelInset(px: number): void {
  const w = Math.max(0, Math.round(px));
  if (usePanelInsetStore.getState().px === w) return;
  usePanelInsetStore.setState({ px: w });
  if (typeof document === 'undefined') return;
  if (w > 0) document.documentElement.style.setProperty('--rf-panel-w', `${w}px`);
  else document.documentElement.style.removeProperty('--rf-panel-w');
}

export const usePanelInset = () => usePanelInsetStore((s) => s.px);
export const panelInsetNow = () => usePanelInsetStore.getState().px;

/** A ref for the panels' column: its width is the inset while it is mounted, 0 after. */
export function usePanelInsetMeter(): (el: HTMLElement | null) => void {
  const observer = useRef<ResizeObserver | null>(null);
  useEffect(() => () => {
    observer.current?.disconnect();
    setPanelInset(0);
  }, []);
  return useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el) {
      setPanelInset(0);
      return;
    }
    const measure = () => setPanelInset(el.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    observer.current = new ResizeObserver(measure);
    observer.current.observe(el);
  }, []);
}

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

/**
 * How wide the import's review dock is on the left (import-review-dock-one-diff-at-a-time): 0 when
 * no import question is open. The tool rail and the legend keep clear of it through the CSS
 * variable `--rf-dock-w`, and the camera frames what a question is about to the right of it.
 */
const useDockInsetStore = create<{ px: number }>(() => ({ px: 0 }));

function setDockInset(px: number): void {
  const w = Math.max(0, Math.round(px));
  if (useDockInsetStore.getState().px === w) return;
  useDockInsetStore.setState({ px: w });
  if (typeof document === 'undefined') return;
  if (w > 0) document.documentElement.style.setProperty('--rf-dock-w', `${w}px`);
  else document.documentElement.style.removeProperty('--rf-dock-w');
}

export const useDockInset = () => useDockInsetStore((s) => s.px);
export const dockInsetNow = () => useDockInsetStore.getState().px;

/** A ref for the dock's host: its width is the inset while it is mounted, 0 after. */
export function useDockInsetMeter(): (el: HTMLElement | null) => void {
  const observer = useRef<ResizeObserver | null>(null);
  useEffect(() => () => {
    observer.current?.disconnect();
    setDockInset(0);
  }, []);
  return useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el) {
      setDockInset(0);
      return;
    }
    const measure = () => setDockInset(el.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    observer.current = new ResizeObserver(measure);
    observer.current.observe(el);
  }, []);
}

/**
 * The planner's LEFT dock (Lager's tree, layer-hierarchy-and-object-lineage-2026-10-22): its width
 * on screen, px, as `--rf-left-w` on the document, so what sits by the canvas's left edge (the tool
 * rail, the legend) moves aside for it. The import's review docks in the same place
 * (import-review-dock-one-diff-at-a-time): while a review claims the slot the tree steps aside,
 * never both at once.
 */
const useLeftDockStore = create<{ px: number; review: number }>(() => ({ px: 0, review: 0 }));

export function setLeftInset(px: number): void {
  const w = Math.max(0, Math.round(px));
  if (useLeftDockStore.getState().px === w) return;
  useLeftDockStore.setState({ px: w });
  if (typeof document === 'undefined') return;
  if (w > 0) document.documentElement.style.setProperty('--rf-left-w', `${w}px`);
  else document.documentElement.style.removeProperty('--rf-left-w');
}

export const useLeftInset = () => useLeftDockStore((s) => s.px);

/** A ref for the left dock: its width is the left inset while it is mounted, 0 after. */
export function useLeftInsetMeter(): (el: HTMLElement | null) => void {
  const observer = useRef<ResizeObserver | null>(null);
  useEffect(() => () => {
    observer.current?.disconnect();
    setLeftInset(0);
  }, []);
  return useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el) {
      setLeftInset(0);
      return;
    }
    const measure = () => setLeftInset(el.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    observer.current = new ResizeObserver(measure);
    observer.current.observe(el);
  }, []);
}

/** Call from the import's review panel with whether it is showing: the tree gives it the left dock. */
export function useLeftDockReview(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    useLeftDockStore.setState((s) => ({ review: s.review + 1 }));
    return () => useLeftDockStore.setState((s) => ({ review: Math.max(0, s.review - 1) }));
  }, [open]);
}

export const useLeftDockTakenByReview = () => useLeftDockStore((s) => s.review > 0);
