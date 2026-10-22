/**
 * Ritbordet's geometry: where the sheet lies and which grid lines it carries
 * (D1, canvas-surface-design-review-2026-10-22).
 *
 * The board is endless and plain. A sheet lies on it only where there is
 * something: the drawn plan and any drawing under it, plus a margin, squared
 * off to whole metres so the grid's metre lines meet its edges. An empty plan
 * has no sheet.
 *
 * The grid is chosen by how far apart its lines are ON SCREEN, not by zoom
 * thresholds: a step shows once its lines are at least MIN_PX apart and fades
 * in until FULL_PX, so zooming never makes the grid jump. Each line is drawn
 * once, at the weight of the coarsest step it belongs to (a metre line is a
 * metre line even where it is also a 10 cm line).
 */

import type { FloorMapShape } from '../../types';
import { shapeBounds, type Bounds } from '../geometry/bounds';

/** The grid's steps in millimetres, finest first; each divides the next. */
export const GRID_STEPS_MM = [100, 500, 1000, 5000, 10000] as const;

/** Alpha of a step's lines once fully faded in: sub-metre faint, metres clearer. */
const STEP_ALPHA: Record<number, number> = { 100: 0.05, 500: 0.07, 1000: 0.11, 5000: 0.15, 10000: 0.15 };
const MIN_PX = 7;
const FULL_PX = 22;

/** Around what is drawn, before squaring off to whole metres. */
export const SHEET_MARGIN_MM = 1500;

export interface GridStep {
  stepMm: number;
  /** Line spacing in world units. */
  step: number;
  alpha: number;
}

/** The steps to draw at this zoom, finest first, with each one's alpha. */
export function gridSteps(zoom: number, worldPerMm: number): GridStep[] {
  const out: GridStep[] = [];
  for (const stepMm of GRID_STEPS_MM) {
    const step = stepMm * worldPerMm;
    const px = step * zoom;
    if (px < MIN_PX) continue;
    const ramp = Math.min(1, (px - MIN_PX) / (FULL_PX - MIN_PX));
    out.push({ stepMm, step, alpha: STEP_ALPHA[stepMm] * ramp });
  }
  return out;
}

export interface GridLine {
  /** World coordinate of the line (x for vertical, y for horizontal). */
  at: number;
  alpha: number;
}

/**
 * The lines across [from, to] in one direction. Each position is drawn once,
 * with the alpha of the coarsest visible step that hits it.
 */
export function gridLines(from: number, to: number, steps: GridStep[]): GridLine[] {
  if (steps.length === 0 || !(to > from)) return [];
  const finest = steps[0];
  const lines: GridLine[] = [];
  const start = Math.ceil(from / finest.step);
  const end = Math.floor(to / finest.step);
  for (let i = start; i <= end; i++) {
    let alpha = finest.alpha;
    for (let k = steps.length - 1; k > 0; k--) {
      const ratio = Math.round(steps[k].step / finest.step);
      if (i % ratio === 0) {
        alpha = Math.max(alpha, steps[k].alpha);
        break;
      }
    }
    if (alpha > 0.004) lines.push({ at: i * finest.step, alpha });
  }
  return lines;
}

/** What makes up the plan on this sheet: everything on it, not the wall views. */
function onSheet(shapes: FloorMapShape[], planId: string | null): FloorMapShape[] {
  return shapes.filter((s) => (!planId || !s.planId || s.planId === planId) && s.shapeViewMode !== 'elevation');
}

/**
 * The sheet under the plan, in world units, or null when the plan is empty.
 * The margin is squared off outward to whole metres from the origin.
 */
export function sheetBounds(shapes: FloorMapShape[], planId: string | null, worldPerMm: number): Bounds | null {
  let acc: Bounds | null = null;
  for (const s of onSheet(shapes, planId)) {
    const b = shapeBounds(s);
    if (!b || ![b.minX, b.minY, b.maxX, b.maxY].every(Number.isFinite)) continue;
    acc = acc
      ? { minX: Math.min(acc.minX, b.minX), minY: Math.min(acc.minY, b.minY), maxX: Math.max(acc.maxX, b.maxX), maxY: Math.max(acc.maxY, b.maxY) }
      : { ...b };
  }
  if (!acc) return null;
  const m = SHEET_MARGIN_MM * worldPerMm;
  const metre = 1000 * worldPerMm;
  return {
    minX: Math.floor((acc.minX - m) / metre) * metre,
    minY: Math.floor((acc.minY - m) / metre) * metre,
    maxX: Math.ceil((acc.maxX + m) / metre) * metre,
    maxY: Math.ceil((acc.maxY + m) / metre) * metre,
  };
}

/** Whether the plan has nothing on it at all (no sheet, the board invites). */
export function planIsEmpty(shapes: FloorMapShape[], planId: string | null): boolean {
  return onSheet(shapes, planId).length === 0;
}
