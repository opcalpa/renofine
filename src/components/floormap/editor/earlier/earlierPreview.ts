/**
 * The earlier state looked at in "Tidigare": drawn as a ghost in the plan and in 3D, the way the original is
 * (originals/). Resting on a row shows it for as long as the pointer is there. A click keeps it (Carl 16 dec: "om jag
 * bara vill titta och jämföra, inte gå tillbaka liksom?"): it stays while one looks round, zooms or changes view, until
 * something else is selected, the row is clicked again, or the step it belongs to is undone.
 */
import { useEffect } from 'react';
import { create } from 'zustand';
import { useFloorMapStore } from '../../store';
import { historyEntries, type HistoryEntry } from '../core/executor';
import type { FloorMapShape } from '../../types';
import { openingHeights, openingWidthMM } from '../geometry/openingGeometry';
import { partOutline } from '../versions/revisionClouds';
import { worldToMm } from '../core/units';
import type { OriginalGhost } from '../originals/originalParts';

/** A state kept on the sheet: whose it is, and the step it was before (the index moves as steps are added). */
export interface KeptState {
  entry: HistoryEntry;
  selectedIds: string[];
  ghosts: OriginalGhost[];
}

interface EarlierPreview {
  /** Under the pointer. */
  resting: OriginalGhost[];
  kept: KeptState | null;
  rest: (ghosts: OriginalGhost[]) => void;
  leave: () => void;
  keep: (kept: KeptState) => void;
  letGo: () => void;
}

export const useEarlierPreview = create<EarlierPreview>((set) => ({
  resting: [],
  kept: null,
  rest: (resting) => set({ resting }),
  leave: () => set({ resting: [] }),
  keep: (kept) => set({ kept }),
  letGo: () => set({ kept: null, resting: [] }),
}));

/** A kept state still holds while the same parts are selected and its step is one Ångra has. */
export function stillKept(kept: KeptState, selectedIds: readonly string[], history: readonly HistoryEntry[]): boolean {
  return kept.selectedIds.length === selectedIds.length && kept.selectedIds.every((id) => selectedIds.includes(id)) && history.includes(kept.entry);
}

/** What the plan and 3D draw: the state under the pointer, else the kept one. */
export function useEarlierGhosts(): OriginalGhost[] {
  const { resting, kept, letGo } = useEarlierPreview();
  const selectedIds = useFloorMapStore((s) => s.selectedShapeIds);
  // Every step changes the shapes, so the history is read again when it has moved.
  useFloorMapStore((s) => s.shapes);
  const gone = !!kept && !stillKept(kept, selectedIds, historyEntries());
  useEffect(() => {
    if (gone) letGo();
  }, [gone, letGo]);
  if (resting.length) return resting;
  return kept && !gone ? kept.ghosts : NONE;
}

const NONE: OriginalGhost[] = [];

/** The ghosts of the selected parts as they were (`before`), each against the wall it stood on then. */
export function earlierGhosts(before: Map<string, FloorMapShape>, shapes: FloorMapShape[], label: string): OriginalGhost[] {
  const pool = [...shapes.filter((s) => !before.has(s.id)), ...before.values()];
  return [...before.values()].flatMap((was): OriginalGhost[] => {
    const outline = partOutline(was, pool);
    if (!outline || outline.length < 3) return [];
    const kind = was.type === 'wall' ? 'wall' : was.type === 'opening' ? 'opening' : 'object';
    const h = was.type === 'opening' ? openingHeights(was) : null;
    const length = was.type === 'wall' && outline.length === 4 ? worldToMm(Math.hypot(outline[1].x - outline[0].x, outline[1].y - outline[0].y)) : 0;
    return [{
      id: was.id,
      kind,
      label,
      outline,
      openings: [],
      original: {
        widthMM: was.type === 'opening' ? openingWidthMM(was) : length,
        heightMM: h?.heightMM ?? was.heightMM ?? 0,
        sillMM: h?.sillMM,
      },
      changes: [],
      updates: {},
    }];
  });
}
