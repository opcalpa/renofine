/**
 * Blad: one plan, read by different trades (Jossi's seven sheets are one
 * drawing with a layer per trade — docs/ritningar-som-lager-2026-10.md §2).
 * A sheet is NOT a new data model: it is a named preset over the view
 * switches that already exist, plus the legend that comes with them.
 *
 * The sheet shown as active is the one the current switches match, never a
 * separate state: flip a switch by hand and the picker says "Eget urval", so
 * "why don't I see the floor heating?" always has an answer in this table.
 * Mått (wall dimensions) and Ytmönster stay switches of their own (Carl
 * 2026-10-13); the room sheet (plan + wall views for one room) comes later.
 */

import type { ProjectSettings } from '../store';

export type SheetId = 'all' | 'plan' | 'floor' | 'electrical';

/** Object-library categories, plus 'surface' — the floor finishes on rooms. */
const ELECTRICAL = ['electrical', 'lighting'];
const LOOSE_FURNITURE = ['furniture'];
const SURFACES = 'surface';

export interface Sheet {
  id: SheetId;
  labelKey: string;
  fallback: string;
  /** What the sheet is for, one line in the picker. */
  hintKey: string;
  hintFallback: string;
  /** Exactly the categories hidden on this sheet ('surface' = floor finishes). */
  hidden: string[];
  /** Floor patterns; undefined = the sheet leaves the Ytmönster switch as it is. */
  patterns?: boolean;
  /**
   * The categories the sheet is about. Every other object is drawn faint and
   * can't be clicked: the way an electrical drawing keeps the furniture as a
   * grey backdrop so you can see where the sockets go.
   */
  focus?: string[];
}

export const SHEETS: Sheet[] = [
  {
    id: 'all',
    labelKey: 'sheets.all',
    fallback: 'Alla lager',
    hintKey: 'sheets.allHint',
    hintFallback: 'Allt på en gång, för att rita',
    hidden: [],
  },
  {
    id: 'plan',
    labelKey: 'sheets.plan',
    fallback: 'Planritning',
    hintKey: 'sheets.planHint',
    hintFallback: 'Väggar, öppningar, rum, inredning och möbler',
    hidden: [SURFACES, ...ELECTRICAL],
  },
  {
    id: 'floor',
    labelKey: 'sheets.floor',
    fallback: 'Golv',
    hintKey: 'sheets.floorHint',
    hintFallback: 'Golv, zoner och golvvärme med teckenförklaring, utan möbler och el',
    hidden: [...LOOSE_FURNITURE, ...ELECTRICAL],
    patterns: true,
  },
  {
    id: 'electrical',
    labelKey: 'sheets.electrical',
    fallback: 'El & tak',
    hintKey: 'sheets.electricalHint',
    hintFallback: 'Uttag, brytare och belysning, med möblerna svagt i bakgrunden',
    hidden: [SURFACES],
    focus: ELECTRICAL,
  },
];

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** The sheet the current switches are, or null for a hand-picked mix. */
export function activeSheet(settings: Pick<ProjectSettings, 'hiddenObjectCategories' | 'showSurfacePatterns'>): Sheet | null {
  return (
    SHEETS.find(
      (s) => sameSet(s.hidden, settings.hiddenObjectCategories) && (s.patterns === undefined || s.patterns === settings.showSurfacePatterns)
    ) ?? null
  );
}

/** The switches a sheet sets; everything else (grid, Mått, unit) stays as the user left it. */
export function sheetSettings(sheet: Sheet): Partial<ProjectSettings> {
  return {
    hiddenObjectCategories: [...sheet.hidden],
    ...(sheet.patterns === undefined ? {} : { showSurfacePatterns: sheet.patterns }),
  };
}
