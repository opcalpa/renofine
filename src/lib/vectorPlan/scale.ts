/**
 * Which scale is this drawing in?
 *
 * A PDF stores page points, not millimetres, and the scale printed in the
 * title block is text we may not have. So every common scale is simply tried:
 * read at the wrong scale, the walls come out too thin or too thick to pair,
 * door gaps too wide to be doors, and rooms vanish or balloon. The scale that
 * yields the most rooms of a plausible size is the suggestion; the person can
 * always override it.
 */

import { detectPlan, type DetectResult } from './rooms.ts';
import type { PageLines } from './segments.ts';

export const CANDIDATE_SCALES = [20, 25, 50, 75, 100, 200] as const;

/** A WC is ~1 m² (Fall A's is 0.9 read off the drawing), so the floor is 0.5. */
const MIN_ROOM_M2 = 0.5;
const MAX_ROOM_M2 = 80;
const MIN_TOTAL_M2 = 10;
const MAX_TOTAL_M2 = 600;
/** Door leaves people actually walk through: M7 to M10 plus a double leaf's half. */
const MIN_DOOR_MM = 600;
const MAX_DOOR_MM = 1100;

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
}

export const mmPerUnitForScale = (scale: number) => (25.4 / 72) * scale;

export function evaluateScale(lines: PageLines, scale: number): ScaleCandidate {
  const mmPerUnit = mmPerUnitForScale(scale);
  const sheetMm2 = lines.width * mmPerUnit * lines.height * mmPerUnit;
  const cellMm = Math.max(20, Math.ceil(Math.sqrt(sheetMm2 / MAX_CELLS)));
  const result = detectPlan(lines.segments, lines.arcs, mmPerUnit, lines, { cellMm });
  const areas = result.rooms.map((r) => r.areaMm2 / 1e6);
  const totalM2 = areas.reduce((s, a) => s + a, 0);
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
  };
}

/**
 * Most plausible rooms with a plausible total. Neighbouring scales often find
 * the same rooms (1:20 and 1:25 differ by a quarter), so a tie goes to the
 * scale whose doors are door-sized — then to the finer scale.
 */
export function suggestScale(candidates: ScaleCandidate[]): ScaleCandidate | null {
  const ranked = candidates
    .filter((c) => c.plausibleTotal && c.plausibleRooms > 0)
    .sort(
      (a, b) =>
        b.plausibleRooms - a.plausibleRooms || b.plausibleDoors - a.plausibleDoors || a.scale - b.scale,
    );
  return ranked[0] ?? null;
}
