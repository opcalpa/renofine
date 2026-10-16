/**
 * Which scale is this drawing in?
 *
 * A PDF stores page points, not millimetres, and the scale printed in the
 * title block is text we may not have. So every common scale is simply tried:
 * read at the wrong scale, the walls come out too thin or too thick to pair,
 * door gaps too wide to be doors, and rooms vanish or balloon. The scale that
 * yields the most rooms of a plausible size is the suggestion; the person can
 * always override it. A scale printed on the sheet is tried too, and wins when
 * the plan reads at it.
 */

import { detectPlan, type DetectResult } from './rooms.ts';
import type { PageLines } from './segments.ts';

export const CANDIDATE_SCALES = [20, 25, 50, 75, 100, 200] as const;

/** The common scales plus the ones the sheet prints, in order. */
export const scalesToTry = (written: readonly number[]): number[] => [...new Set([...CANDIDATE_SCALES, ...written])].sort((a, b) => a - b);

/** A WC is ~1 m² (Fall A's is 0.9 read off the drawing), so the floor is 0.5. */
const MIN_ROOM_M2 = 0.5;
const MAX_ROOM_M2 = 80;
const MIN_TOTAL_M2 = 10;
const MAX_TOTAL_M2 = 600;
/** Door leaves people actually walk through: M7 to M10 plus a double leaf's half. */
const MIN_DOOR_MM = 600;
const MAX_DOOR_MM = 1100;

/**
 * Cabinet, wardrobe and appliance modules (IKEA, Ballingslöv, Vedum): fronts
 * 300–800 wide, carcasses 600 deep. Read at the right scale, an architect's
 * fixtures land on these to the millimetre; a quarter off, almost none do.
 * Measured 2026-10-14 on Jossi's seven sheets: at 1:20 38/46 sides hit, at
 * 1:25 4/60 — the one signal that tells two neighbouring scales apart.
 */
const MODULES_MM = [300, 400, 450, 500, 600, 800];
const MODULE_TOL_MM = 15;
/** Module evidence counts from this many fixture sides… */
const MODULE_MIN_SIDES = 8;
/** …when this share of them hits, and no other scale comes close. */
const MODULE_SHARE = 0.4;
/**
 * How far ahead the module share must be. 2.5, not 3: with furniture lines no
 * longer read as walls, more fixtures are found at a wrong scale too (rev E
 * at 1:25: 11/46), and the right one led by 2.9× (28/40 at 1:20).
 */
const MODULE_LEAD = 2.5;

/**
 * A plan has at least a room and a bathroom. One "room" is what the detector
 * returns when it found no walls at all — the sheet's frame, or the outline of
 * an estate agent's plan drawn with filled walls (14 Oct 2026: nine of ten
 * Peab/Riksbyggen sale plans gave 0–1 rooms at "1:20"). Better to say so.
 */
const MIN_PLAN_ROOMS = 2;

/**
 * The flat's area written on the sheet ("89 kvm") bounds the scale: one that
 * reads the plan at under half or over twice that area is the wrong scale.
 * Peab 02 (16 Oct 2026): 1:75 read 20 of 50 m² and won because nothing said
 * otherwise. A scale printed on the sheet is exempt — the sheet said it.
 */
const WRITTEN_AREA_MIN = 0.5;
const WRITTEN_AREA_MAX = 2;

const fitsWrittenArea = (c: ScaleCandidate, writtenM2: number | null) =>
  !writtenM2 || (c.totalM2 >= WRITTEN_AREA_MIN * writtenM2 && c.totalM2 <= WRITTEN_AREA_MAX * writtenM2);

/**
 * The line reader found under half the area written on the sheet (or no plan
 * at all): the import's ladder should try the page as a picture. False when
 * the sheet states no area — then there is nothing to measure against.
 */
export const shortOfWrittenArea = (best: ScaleCandidate | null, writtenM2: number | null): boolean =>
  !!writtenM2 && (!best || best.totalM2 < WRITTEN_AREA_MIN * writtenM2);

/** Keep the room raster under ~2 M cells whatever the sheet and scale. */
const MAX_CELLS = 2_000_000;

export interface ScaleCandidate {
  scale: number;
  mmPerUnit: number;
  result: DetectResult;
  /** Rooms of plausible size (0.5–80 m²). */
  plausibleRooms: number;
  /** Doors whose width is a real door's (600–1100 mm) at this scale. */
  plausibleDoors: number;
  totalM2: number;
  /** False when the total floor area is implausible for one plan. */
  plausibleTotal: boolean;
  /** Fixture sides that measure a standard module at this scale, of how many. */
  moduleHits: number;
  moduleSides: number;
}

export const mmPerUnitForScale = (scale: number) => (25.4 / 72) * scale;

export function evaluateScale(lines: PageLines, scale: number): ScaleCandidate {
  const mmPerUnit = mmPerUnitForScale(scale);
  const sheetMm2 = lines.width * mmPerUnit * lines.height * mmPerUnit;
  const cellMm = Math.max(20, Math.ceil(Math.sqrt(sheetMm2 / MAX_CELLS)));
  const result = detectPlan(lines.segments, lines.arcs, mmPerUnit, lines, { cellMm });
  // Balconies are not evidence for a scale: at a wrong scale every pocket at the sheet's edge looks like one.
  const areas = result.rooms.filter((r) => r.kind !== 'balcony').map((r) => r.areaMm2 / 1e6);
  const totalM2 = areas.reduce((s, a) => s + a, 0);
  const sides = result.fixtures.flatMap((f) => [f.w, f.h]);
  return {
    scale,
    mmPerUnit,
    result,
    plausibleRooms: areas.filter((a) => a >= MIN_ROOM_M2 && a <= MAX_ROOM_M2).length,
    plausibleDoors: result.doors.filter((d) => {
      const w = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
      return w >= MIN_DOOR_MM && w <= MAX_DOOR_MM;
    }).length,
    totalM2,
    plausibleTotal: totalM2 >= MIN_TOTAL_M2 && totalM2 <= MAX_TOTAL_M2,
    moduleHits: sides.filter((d) => MODULES_MM.some((m) => Math.abs(d - m) <= MODULE_TOL_MM)).length,
    moduleSides: sides.length,
  };
}

const moduleShare = (c: ScaleCandidate) => (c.moduleSides >= MODULE_MIN_SIDES ? c.moduleHits / c.moduleSides : 0);

/**
 * Fixtures that measure as cabinet modules settle it: the furniture is drawn
 * to size, the rooms only seem plausible at two neighbouring scales. Without
 * that evidence: most plausible rooms with a plausible total, a tie to the
 * scale whose doors are door-sized, then to the finer scale. With the flat's
 * area written on the sheet, only scales that read near it are considered.
 */
export function suggestScale(
  candidates: ScaleCandidate[],
  written: readonly number[] = [],
  writtenM2: number | null = null,
): ScaleCandidate | null {
  const plans = candidates.filter((c) => c.plausibleTotal && c.plausibleRooms >= MIN_PLAN_ROOMS);
  // The scale printed on the sheet wins when it reads as a plan (scaleText.ts).
  const said = plans.filter((c) => written.includes(c.scale)).sort((a, b) => b.plausibleRooms - a.plausibleRooms);
  if (said.length) return said[0];
  const usable = plans.filter((c) => fitsWrittenArea(c, writtenM2));
  const byModules = [...usable].sort((a, b) => moduleShare(b) - moduleShare(a));
  const [first, second] = byModules;
  if (first && moduleShare(first) >= MODULE_SHARE && (!second || moduleShare(first) >= MODULE_LEAD * moduleShare(second))) return first;
  const ranked = usable
    .sort(
      (a, b) =>
        b.plausibleRooms - a.plausibleRooms || b.plausibleDoors - a.plausibleDoors || a.scale - b.scale,
    );
  return ranked[0] ?? null;
}
