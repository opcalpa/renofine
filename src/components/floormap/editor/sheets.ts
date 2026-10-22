/**
 * Blad: one plan, read by different trades (Jossi's seven sheets are one
 * drawing with a layer per trade — docs/ritningar-som-lager-2026-10.md §2).
 * A sheet is NOT a new data model: it is a named preset over the register in
 * `planLayers.ts`. It names the details it turns off; the keys and switches
 * follow from the register, plus the legend that comes with them.
 *
 * The sheet shown as active is the one the current switches match, never a
 * separate state: flip a switch by hand and the picker says "Eget urval", so
 * "why don't I see the floor heating?" always has an answer in this table.
 * Mått and Rityta are never on a sheet (Carl 2026-10-13); the room sheet
 * (plan + wall views for one room) comes later.
 */

import type { ProjectSettings } from '../store';
import { OFF_SHEET_KEYS, planGroup, presetOf, type PlanDetailId } from './planLayers';

export type SheetId = 'all' | 'plan' | 'floor' | 'electrical';

const FLOOR_GROUP: PlanDetailId[] = planGroup('floor').details.map((d) => d.id);
const ELECTRICAL_GROUP: PlanDetailId[] = planGroup('electrical').details.map((d) => d.id);
/** The categories the El & tak sheet is about (the El & tak group's keys). */
const ELECTRICAL = presetOf(ELECTRICAL_GROUP).hidden;

export interface Sheet {
  id: SheetId;
  labelKey: string;
  fallback: string;
  /** What the sheet is for, one line in the picker. */
  hintKey: string;
  hintFallback: string;
  /** The details of `planLayers.ts` the sheet turns off; every other sheet-scoped detail is on. */
  hiddenDetails: PlanDetailId[];
  /** Exactly the keys hidden on this sheet, read from the register. */
  hidden: string[];
  /** Floor patterns on this sheet. */
  patterns: boolean;
  /**
   * The categories the sheet is about. Every other object is drawn faint and
   * can't be clicked: the way an electrical drawing keeps the furniture as a
   * grey backdrop so you can see where the sockets go.
   */
  focus?: string[];
  /**
   * Categories drawn as their dashed footprint, the way a floor drawing shows
   * the cabinets standing on the floor (Jossi's Golv sheet): not hidden, not
   * faint, only where they stand. What hangs on the wall is left off.
   */
  dashed?: string[];
}

const sheet = (s: Omit<Sheet, 'hidden' | 'patterns'>): Sheet => ({ ...s, ...presetOf(s.hiddenDetails) });

export const SHEETS: Sheet[] = [
  sheet({
    id: 'all',
    labelKey: 'sheets.all',
    fallback: 'Allt',
    hintKey: 'sheets.allHint',
    hintFallback: 'Allt på en gång, för att rita',
    hiddenDetails: [],
  }),
  sheet({
    id: 'plan',
    labelKey: 'sheets.plan',
    fallback: 'Planritning',
    hintKey: 'sheets.planHint',
    hintFallback: 'Väggar, öppningar, rum, inredning och möbler',
    hiddenDetails: [...FLOOR_GROUP, ...ELECTRICAL_GROUP],
  }),
  sheet({
    id: 'floor',
    labelKey: 'sheets.floor',
    fallback: 'Golv',
    hintKey: 'sheets.floorHint',
    hintFallback: 'Golv, zoner och golvvärme med teckenförklaring, utan lösa möbler och el',
    hiddenDetails: ['looseFurniture', ...ELECTRICAL_GROUP],
    dashed: ['kitchen', 'appliances'],
  }),
  sheet({
    id: 'electrical',
    labelKey: 'sheets.electrical',
    fallback: 'El & tak',
    hintKey: 'sheets.electricalHint',
    hintFallback: 'Uttag, brytare och belysning, med möblerna svagt i bakgrunden',
    hiddenDetails: FLOOR_GROUP,
    focus: ELECTRICAL,
  }),
];

const onSheets = (keys: string[]) => keys.filter((k) => !OFF_SHEET_KEYS.includes(k));
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** The sheet the current switches are, or null for a hand-picked mix. Mått and Rityta never count. */
export function activeSheet(settings: Pick<ProjectSettings, 'hiddenObjectCategories' | 'showSurfacePatterns'>): Sheet | null {
  const hidden = onSheets(settings.hiddenObjectCategories);
  return SHEETS.find((s) => sameSet(s.hidden, hidden) && s.patterns === settings.showSurfacePatterns) ?? null;
}

/** The switches a sheet sets; everything else (grid, Mått, unit) stays as the user left it. */
export function sheetSettings(sheet: Sheet, currentHidden: string[] = []): Partial<ProjectSettings> {
  return {
    hiddenObjectCategories: [...sheet.hidden, ...currentHidden.filter((k) => OFF_SHEET_KEYS.includes(k))],
    showSurfacePatterns: sheet.patterns,
  };
}
