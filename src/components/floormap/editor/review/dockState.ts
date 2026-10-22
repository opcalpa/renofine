/**
 * What the import's review dock is working through, kept outside the components that ask, so a sheet
 * of wall views lives on when its wall view opens (Carl 22 okt: "kändes som att jag hoppade ur
 * importflödet när jag valde att titta på väggvyn").
 *
 * A wall view sheet becomes a run: its views one at a time, each matched to a wall. "Öppna väggen"
 * opens that wall with the sheet read; laying it on (or skipping) moves to the next view; "Fortsätt
 * importen" ends the run and the folder's next sheet comes.
 */

import { create } from 'zustand';
import type { ViewWalls } from '../../elevation/sheetWalls';
import type { DockSheet } from './ImportDock';
import type { Ghost } from './revisionDiffs';

export interface RunView {
  widthMm: number;
  /** The view's place on the page: which view the wall view reads when the sheet has several. */
  x0: number;
  floorY: number;
  walls: ViewWalls;
}

export type ViewOutcome = 'laid' | 'skipped';

export interface WallViewRun {
  bytes: Uint8Array;
  name: string;
  sheet: DockSheet;
  views: RunView[];
  index: number;
  /** The wall chosen for each view, when it is not the suggested one ("Fel vägg? Välj en annan"). */
  chosenWall: Record<number, string>;
  outcome: Record<number, ViewOutcome>;
}

/** The two lengths of a wall while the dock asks which holds: drawn on the wall in the wall view. */
export interface LengthCompare {
  wallId: string;
  planMm: number;
  viewMm: number;
}

interface DockState {
  /** A sheet is being read and asked about (VectorImportDialog): other questions wait. */
  sheetOpen: boolean;
  run: WallViewRun | null;
  compare: LengthCompare | null;
  setCompare: (c: LengthCompare | null) => void;
  /** Where a new version puts the difference in hand, dashed over the plan (world units). */
  ghost: Ghost[] | null;
  setGhost: (g: Ghost[] | null) => void;
  setSheetOpen: (open: boolean) => void;
  startRun: (run: Omit<WallViewRun, 'index' | 'chosenWall' | 'outcome'>) => void;
  goTo: (index: number) => void;
  chooseWall: (index: number, wallId: string) => void;
  /** The view in hand was laid on its wall or skipped: on to the next one not yet answered. */
  settle: (outcome: ViewOutcome) => void;
  endRun: () => void;
}

/** The next view after `from` without an answer, else null. */
export function nextOpen(run: Pick<WallViewRun, 'views' | 'outcome'>, from: number): number | null {
  for (let k = 1; k <= run.views.length; k++) {
    const i = (from + k) % run.views.length;
    if (!run.outcome[i]) return i;
  }
  return null;
}

export const useImportDock = create<DockState>((set) => ({
  sheetOpen: false,
  run: null,
  compare: null,
  setCompare: (c) => set({ compare: c }),
  ghost: null,
  setGhost: (g) => set({ ghost: g }),
  setSheetOpen: (open) => set({ sheetOpen: open }),
  startRun: (run) => set({ run: { ...run, index: 0, chosenWall: {}, outcome: {} } }),
  goTo: (index) => set((s) => (s.run ? { run: { ...s.run, index: Math.max(0, Math.min(s.run.views.length - 1, index)) } } : {})),
  chooseWall: (index, wallId) => set((s) => (s.run ? { run: { ...s.run, chosenWall: { ...s.run.chosenWall, [index]: wallId } } } : {})),
  settle: (outcome) =>
    set((s) => {
      if (!s.run) return {};
      const answered = { ...s.run, outcome: { ...s.run.outcome, [s.run.index]: outcome } };
      const next = nextOpen(answered, s.run.index);
      return { run: { ...answered, index: next ?? s.run.index } };
    }),
  endRun: () => set({ run: null }),
}));

/** Every view of the run has an answer. */
export const runDone = (run: WallViewRun) => run.views.every((_, i) => !!run.outcome[i]);
