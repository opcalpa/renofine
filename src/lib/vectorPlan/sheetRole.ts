/**
 * A folder of drawings, sorted by what each sheet adds to the home
 * (BACKLOG drawings-folder-builds-the-twin). Pure: what the readers found per
 * sheet in, one role and one reason per sheet out, in the order they go in.
 *
 * - **Grunden** (`base`): the one plan sheet that gives walls and rooms. In a
 *   set, the sheets that agree with each other (one registers on the other,
 *   `register.ts`, either way at SURE_FIT) are one family; the largest family
 *   is the home, and its plainest plan is the base: the most rooms, then the
 *   one that brings least else (no floor pattern, no electrical). A sheet that
 *   carries the floors or the lamps is a layer on that base, not the base.
 *   Measured on Jossi's folder (evals/run-twin.mjs, "mappen"): Layout (2),
 *   Flooring and Ceiling agree at 99 %; Layout and Layout (1) are another
 *   version of the flat and agree only with each other.
 * - **Lagerblad** (`layer`): a plan sheet of the base's family that brings a
 *   floor pattern or electrical. It only lays those on; walls and rooms stay.
 * - **Väggvyer** (`views`): two or more wall views on the sheet. They are hung
 *   on the base's walls, one sheet at a time, after the base. Two copies of one
 *   sheet in the folder (Kitchen, Kitchen (1)): only the newest goes in, said as
 *   "ny version av Kitchen"; the older one is left out with that reason.
 * - **Detaljblad** (`detail`): line work with no rooms and no views (a worktop
 *   cut list, a sofa). Nothing in the planner hangs on it yet: said, not laid in.
 * - Everything else is said with its reason and not laid in: another version
 *   of the plan (half its walls on the base, as many rooms: a revision), another
 *   plan, the same plan again with nothing new, a text document, a scan, a picture.
 *
 * With a plan already drawn there is no base in the folder: every plan sheet
 * is judged against the plan you have.
 */

import { registerSheet, type Line } from './register.ts';

export type SheetRole = 'base' | 'layer' | 'views' | 'detail';

/** Why a sheet has its role, or why it is left out: said on its row. */
export type SheetWhy =
  | 'base'
  | 'floor'
  | 'el'
  | 'floorAndEl'
  | 'views'
  | 'viewsNewVersion'
  | 'viewsOlder'
  | 'viewsNoPlan'
  | 'detail'
  | 'samePlan'
  | 'otherPlan'
  | 'otherVersion'
  | 'document'
  | 'scan'
  | 'picture';

/** Two sheets of one home agree this well, one onto the other (the import's SURE_FIT). */
export const AGREE_FIT = 0.8;
/** Half the walls land, and about as many rooms: another version of the same plan (register.ts REGISTER_MIN_FIT). */
const VERSION_FIT = 0.5;
const VERSION_ROOMS = 2;
/** Fewer lines than this is no drawing to read (the import's MIN_LINES). */
export const MIN_LINES = 20;
/** A page with this many words and no plan or views is a document, not a drawing. */
const DOCUMENT_WORDS = 10;
/** A plan sheet has at least this many rooms of plausible size. */
export const PLAN_ROOMS = 3;
/** Two or more views make a sheet of wall views (a plan holds at most one by chance, sheetKind.ts). */
const VIEWS = 2;

/** What the readers found on one sheet, before it is compared with anything. */
export interface SheetReading {
  name: string;
  /** When the file was last changed (ms), when the browser knows: tells two copies of one sheet apart. */
  modified?: number;
  /** Line work in the title block's corner (`titleBlockMarks`): each revision row adds its text. */
  titleMarks?: number;
  picture?: boolean;
  /** Line segments after the hatch is taken out. */
  lines: number;
  /** Words of text on the page. */
  words: number;
  views: number;
  /** Plausible rooms at the set's scale; 0 when it is no plan. */
  rooms: number;
  /** The plan's walls, mm (the main plan only); empty when it is no plan. */
  walls: Line[];
  /** It carries a floor pattern (hatch areas) or electrical symbols of its own. */
  floorAreas: number;
  elSymbols: number;
}

/** What a sheet adds to the base or to the plan you have, once compared. */
export interface SheetAdds {
  /** The base's (or plan's) rooms that get a floor out of it. */
  floorRooms: number;
  elSymbols: number;
}

export interface SortedSheet {
  index: number;
  name: string;
  role: SheetRole | null;
  why: SheetWhy;
  /** Laid in, in `order`; false = said on its row, grey, with `why`. */
  goesIn: boolean;
  views: number;
  floorRooms: number;
  elSymbols: number;
  /** A wall view sheet with copies in the folder: the copy's name it is newer or older than ("Kitchen"). */
  versionOf?: string;
}

/** "Kitchen (1).pdf" → "kitchen": the name one sheet keeps across its downloaded copies. */
export const sheetStem = (name: string) =>
  name
    .replace(/\.[a-z0-9]{2,4}$/i, '')
    .replace(/\s*\(\d+\)$/, '')
    .trim()
    .toLocaleLowerCase('sv-SE');

/** "Kitchen (2).pdf" → 2, "Kitchen.pdf" → 0: the browser numbers each new download of the same file. */
const copyNumber = (name: string) => Number(name.replace(/\.[a-z0-9]{2,4}$/i, '').match(/\((\d+)\)$/)?.[1] ?? 0);

/**
 * How much is drawn in a sheet's bottom right corner, where the title block and its revision
 * table sit: each revision row adds a line of text, so of two copies of one sheet the later
 * revision has more. Measured on Jossi's folder: Bathroom (rev A–D) 535 against Bathroom (1)
 * (rev A) 511, Kitchen (rev A) 487 against Kitchen (1) (no rev) 367; the file times and the
 * download numbers both pointed the other way.
 */
export function titleBlockMarks(lines: { segments: { x1: number; y1: number; x2: number; y2: number }[]; width: number; height: number }): number {
  const x0 = 0.83 * lines.width, y0 = 0.77 * lines.height;
  return lines.segments.filter((s) => Math.min(s.x1, s.x2) > x0 && Math.min(s.y1, s.y2) > y0).length;
}

/** Two copies' title blocks differ this much before the one with more is taken as the later revision. */
const MARKS_APART = 0.03;

type Copy = { name: string; modified?: number; titleMarks?: number };

/** The later of two copies of one sheet: more revision rows, else changed later, else the higher download number. */
function later<T extends Copy>(a: T, b: T): T {
  if (a.titleMarks !== undefined && b.titleMarks !== undefined && Math.abs(a.titleMarks - b.titleMarks) > MARKS_APART * Math.max(a.titleMarks, b.titleMarks)) {
    return b.titleMarks > a.titleMarks ? b : a;
  }
  if (a.modified !== undefined && b.modified !== undefined && a.modified !== b.modified) return b.modified > a.modified ? b : a;
  return copyNumber(b.name) > copyNumber(a.name) ? b : a;
}

/** The newest of several copies of one sheet (Kitchen, Kitchen (1)). */
export const newestCopy = <T extends Copy>(copies: T[]): T => copies.reduce(later);

const isPlan = (r: SheetReading) => !r.picture && r.lines >= MIN_LINES && r.views < VIEWS && r.rooms >= PLAN_ROOMS && r.walls.length > 0;

/** How well two plan sheets agree: the better of the two ways one lands on the other. */
export function agreement(a: Line[], b: Line[]): number {
  return Math.max(registerSheet(a, b)?.fit ?? 0, registerSheet(b, a)?.fit ?? 0);
}

/**
 * The base among the folder's sheets: index into `readings`, or null when no
 * sheet is a plan. `agree` is overridable for the evals' own loader.
 */
export function pickBase(readings: SheetReading[], agree: (a: Line[], b: Line[]) => number = agreement): number | null {
  const plans = readings.map((r, i) => ({ r, i })).filter(({ r }) => isPlan(r));
  if (!plans.length) return null;
  // Families: sheets joined by agreement (a sheet agrees with every sheet in its family through some chain).
  const family = plans.map((_, k) => k);
  const root = (k: number): number => (family[k] === k ? k : (family[k] = root(family[k])));
  for (let a = 0; a < plans.length; a++)
    for (let b = a + 1; b < plans.length; b++) if (agree(plans[a].r.walls, plans[b].r.walls) >= AGREE_FIT) family[root(a)] = root(b);
  const size = new Map<number, number>();
  plans.forEach((_, k) => size.set(root(k), (size.get(root(k)) ?? 0) + 1));
  const brings = (r: SheetReading) => (r.floorAreas > 0 ? 1 : 0) + (r.elSymbols > 0 ? 1 : 0);
  const best = [...plans.keys()].sort(
    (a, b) =>
      size.get(root(b))! - size.get(root(a))! ||
      plans[b].r.rooms - plans[a].r.rooms ||
      brings(plans[a].r) - brings(plans[b].r) ||
      a - b,
  )[0];
  return plans[best].i;
}

/**
 * Each sheet's role and reason, in the order the sheets go in: the base, then
 * the layers, then the wall views, then (not laid in) the rest.
 *
 * `fits[i]`: how well sheet i agrees with the base or the plan you have
 * (`agreement`), null when not compared. `adds[i]`: what it would lay there.
 * `hasPlan`: there is a base, or a plan already drawn, for views to hang on.
 */
export function sortSheets(
  readings: SheetReading[],
  base: number | null,
  fits: (number | null)[],
  adds: (SheetAdds | null)[],
  hasPlan: boolean,
): SortedSheet[] {
  const out = readings.map((r, index): SortedSheet => {
    const a = adds[index];
    const row = (role: SheetRole | null, why: SheetWhy, goesIn: boolean): SortedSheet => ({
      index,
      name: r.name,
      role,
      why,
      goesIn,
      views: r.views,
      floorRooms: a?.floorRooms ?? 0,
      elSymbols: a?.elSymbols ?? 0,
    });
    if (r.picture) return row(null, 'picture', false);
    if (r.lines < MIN_LINES) return row(null, r.words >= DOCUMENT_WORDS ? 'document' : 'scan', false);
    if (index === base) return row('base', 'base', true);
    // One wall view on its own sheet is a sheet of wall views too, unless it is a plan (blind review 22 okt:
    // the bathroom's single view was "en detaljritning" and left out).
    if (r.views >= VIEWS || (r.views >= 1 && !isPlan(r))) return hasPlan ? row('views', 'views', true) : row('views', 'viewsNoPlan', false);
    if (isPlan(r)) {
      const fit = fits[index] ?? 0;
      // Half its walls on the base and about its rooms: a revision of the same home, said as one (blind review 21 okt).
      const baseRooms = base === null ? null : readings[base].rooms;
      if (fit < AGREE_FIT) return row(null, fit >= VERSION_FIT && baseRooms !== null && Math.abs(r.rooms - baseRooms) <= VERSION_ROOMS ? 'otherVersion' : 'otherPlan', false);
      const floor = (a?.floorRooms ?? 0) > 0, el = (a?.elSymbols ?? 0) > 0;
      if (!floor && !el) return row(null, 'samePlan', false);
      return row('layer', floor && el ? 'floorAndEl' : floor ? 'floor' : 'el', true);
    }
    return row(r.words >= DOCUMENT_WORDS ? null : 'detail', r.words >= DOCUMENT_WORDS ? 'document' : 'detail', false);
  });
  // Two copies of one wall view sheet (Kitchen, Kitchen (1)): the newest goes in, said as a new version; the rest are left out.
  const views = out.filter((s) => s.role === 'views' && s.goesIn);
  const stems = new Map<string, SortedSheet[]>();
  for (const s of views) stems.set(sheetStem(s.name), [...(stems.get(sheetStem(s.name)) ?? []), s]);
  for (const copies of stems.values()) {
    if (copies.length < 2) continue;
    const newest = newestCopy(copies.map((c) => ({ ...c, modified: readings[c.index].modified, titleMarks: readings[c.index].titleMarks })));
    const kept = copies.find((c) => c.index === newest.index)!;
    const older = copies.filter((c) => c !== kept);
    kept.why = 'viewsNewVersion';
    kept.versionOf = older[0].name;
    for (const c of older) {
      c.why = 'viewsOlder';
      c.goesIn = false;
      c.versionOf = kept.name;
    }
  }
  const rank = (s: SortedSheet) => (!s.goesIn ? 4 : s.role === 'base' ? 0 : s.role === 'layer' ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b) || a.index - b.index);
}
