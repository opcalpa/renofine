/**
 * When a details panel opens over the canvas, or the selection changes while one is open, the camera
 * slides the chosen room or object out from under the panel (`panBesidePanel`). Only then: a user
 * who pans afterwards is never pulled back.
 */

import { useEffect, type RefObject } from 'react';
import { useFloorMapStore } from '../store';
import { dockInsetNow, usePanelInset } from '@/lib/sidePanel';
import { unionBounds } from './geometry/bounds';
import { panBesidePanel } from './panelClearance';
import { useEditorUiStore } from './state/uiStore';

const SLIDE_MS = 220;

function freeSpan(container: HTMLElement, inset: number) {
  const rect = container.getBoundingClientRect();
  // The import's dock lies on the left edge and the rail beside it (--rf-dock-w): the room is never slid under either.
  const dock = dockInsetNow();
  const rail = document.querySelector('[data-testid="editor-v2-toolbar"]')?.getBoundingClientRect();
  const x0 = Math.max(dock, rail && rail.right > rect.left && rail.left < rect.left + dock + 120 ? rail.right - rect.left : 0);
  // The panel column's left edge, in canvas pixels: the canvas may be narrower than the window.
  const panel = document.querySelector('[data-testid="details-panels"]')?.getBoundingClientRect();
  const x1 = panel && panel.width > 0 ? Math.min(rect.width, panel.left - rect.left) : rect.width - inset;
  return { x0, x1 };
}

export function useKeepSelectionBesidePanel(containerRef: RefObject<HTMLElement>): void {
  const inset = usePanelInset();
  const selectionKey = useFloorMapStore((s) => s.selectedShapeIds.join(','));

  useEffect(() => {
    const container = containerRef.current;
    if (!container || inset <= 0 || !selectionKey) return;
    const store = useFloorMapStore.getState();
    const bounds = unionBounds(store.shapes.filter((s) => store.selectedShapeIds.includes(s.id)));
    if (!bounds) return;
    const { zoom, panX } = store.viewState;
    const dx = panBesidePanel(
      { x0: bounds.minX * zoom + panX, x1: bounds.maxX * zoom + panX },
      freeSpan(container, inset),
    );
    if (Math.abs(dx) < 1) return;
    const from = panX;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / SLIDE_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      useFloorMapStore.getState().setViewState({ panX: from + dx * eased });
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      // Interrupted (another selection, the panel closed): land where it was going, never halfway.
      const now = useFloorMapStore.getState().viewState.panX;
      if (Math.abs(now - (from + dx)) > 0.5 && Math.abs(now - from) < Math.abs(dx)) {
        useFloorMapStore.getState().setViewState({ panX: from + dx });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the panel opens or the selection changes, never on pan
  }, [inset, selectionKey]);
}

/** The phone's sheet covers the bottom of the canvas (PhoneSheetHandle): its top edge, in canvas pixels, or null. */
function sheetTop(container: HTMLElement): number | null {
  if (!window.matchMedia?.('(max-width: 767px)').matches) return null;
  const sheet = document.querySelector('[data-testid="details-panels"] aside')?.getBoundingClientRect();
  if (!sheet || sheet.height === 0) return null;
  return sheet.top - container.getBoundingClientRect().top;
}

/**
 * On a phone the details come up as a sheet over the lower half: the chosen room or object slides
 * up into the part of the drawing that still shows, so you see where it is while you read about it.
 */
export function useKeepSelectionAboveSheet(containerRef: RefObject<HTMLElement>): void {
  const selectionKey = useFloorMapStore((s) => s.selectedShapeIds.join(','));
  // A sheet that opens on what is already selected (Detaljer, the layers tree) counts too.
  const sheetKey = useEditorUiStore((s) => [s.objectDetailsId, s.wallDetailsId, s.roomPanelId, s.openingDetailsId].join(','));
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !selectionKey) return;
    let frame = requestAnimationFrame(() => {
      // The sheet mounts with the selection: measured a frame later.
      const top = sheetTop(container);
      if (top === null) return;
      const store = useFloorMapStore.getState();
      const bounds = unionBounds(store.shapes.filter((s) => store.selectedShapeIds.includes(s.id)));
      if (!bounds) return;
      const { zoom, panY } = store.viewState;
      const mid = ((bounds.minY + bounds.maxY) / 2) * zoom + panY;
      if (mid > 24 && mid < top - 24) return;
      const dy = top / 2 - mid;
      const from = panY;
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / SLIDE_MS);
        const eased = 1 - Math.pow(1 - t, 3);
        useFloorMapStore.getState().setViewState({ panY: from + dy * eased });
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the selection or the open sheet changes, never on pan
  }, [selectionKey, sheetKey]);
}
