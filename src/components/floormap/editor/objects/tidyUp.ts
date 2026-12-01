/**
 * "Rätta till" (domen 1 dec, Carl: "liknande quantize-knapp som i Logic ... för våra utritade objekt och skivor"): the
 * selected things are put right within a tolerance, at once, one undo step. Gaps and overlaps under TOL_MM against
 * what they stand by (each other, cupboards, walls, the floor) are closed; angles within TURN_DEG become square; measures
 * become whole millimetres; a board that nearly fits between two faces is cut to fit. What lies outside the tolerance is
 * an intention and is left alone, and said.
 *
 * Pure planning: `tidyPlan` reads shapes and says what to do; the button carries it out with the editor's commands.
 */
import type { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { isBoardId } from '../../objectLibrary/boards';
import { clearBoxOf, obstaclesFor, type ClearBox } from './objectClearance';
import { objectPlacement } from './objectModel';
import { objectSize } from './objectSize';

export const TOL_MM = 30;
export const TURN_DEG = 5;
const TOUCH = 0.01;

export interface TidyStep {
  id: string;
  /** New centre (plan world units) and rotation, when it moves or turns. */
  center?: { x: number; y: number };
  rotation?: number;
  /** New measures in mm, when they change. */
  size?: { width?: number; depth?: number; height?: number; bottom?: number };
}

export interface TidyReport {
  steps: TidyStep[];
  closed: number;
  turned: number;
  cut: number;
  rounded: number;
  /** Gaps between TOL_MM and 3 × TOL_MM it saw and left: likely meant, worth saying. */
  leftGaps: number;
}

const isBoard = (s: FloorMapShape) => isBoardId(s.metadata?.unifiedObjectId as string | undefined);

type Axis = 'x' | 'y';
const keys = (axis: Axis) => (axis === 'x' ? (['minX', 'maxX', 'minY', 'maxY'] as const) : (['minY', 'maxY', 'minX', 'maxX'] as const));

/** The nearest face on each side along `axis` among boxes that share our height and stand across from us. */
function facesAlong(me: ClearBox, others: ClearBox[], axis: Axis): { lo: number | null; hi: number | null } {
  const [min, max, oMin, oMax] = keys(axis);
  const mid = (me[min] + me[max]) / 2;
  let lo: number | null = null;
  let hi: number | null = null;
  for (const o of others) {
    const across = Math.min(me[oMax], o[oMax]) - Math.max(me[oMin], o[oMin]) > TOUCH;
    const level = Math.min(me.top, o.top) - Math.max(me.bottom, o.bottom) > 1;
    if (!across || !level) continue;
    if ((o[min] + o[max]) / 2 < mid) {
      if (lo === null || Math.abs(o[max] - me[min]) < Math.abs(lo - me[min])) lo = o[max];
    } else if (hi === null || Math.abs(o[min] - me[max]) < Math.abs(hi - me[max])) {
      hi = o[min];
    }
  }
  return { lo, hi };
}

/** Plan what "Rätta till" does to `ids` among `shapes`. */
export function tidyPlan(ids: string[], shapes: FloorMapShape[]): TidyReport {
  const ppm = worldPerMm();
  const tol = TOL_MM * ppm;
  const report: TidyReport = { steps: [], closed: 0, turned: 0, cut: 0, rounded: 0, leftGaps: 0 };
  for (const id of ids) {
    const shape = shapes.find((s) => s.id === id);
    const size = shape ? objectSize(shape) : null;
    const box = shape ? clearBoxOf(shape) : null;
    if (!shape || !size || !box || shape.locked) continue;
    const step: TidyStep = { id };
    const sizeNext: NonNullable<TidyStep['size']> = {};
    const hosted = !!shape.wallRelative?.wallId;

    // Whole millimetres.
    for (const k of ['width', 'depth', 'height', 'bottom'] as const) {
      const v = size[k];
      if (v != null && Math.abs(v - Math.round(v)) > 0.01) sizeNext[k] = Math.round(v);
    }
    if (Object.keys(sizeNext).length) report.rounded++;

    if (!hosted) {
      // Square: within a few degrees of a quarter turn it is meant square.
      const { center, rotation } = objectPlacement(shape);
      const near = Math.round(rotation / 90) * 90;
      if (Math.abs(rotation - near) > 0.01 && Math.abs(rotation - near) <= TURN_DEG) {
        step.rotation = ((near % 360) + 360) % 360;
        report.turned++;
      }

      // Down onto the floor or onto what is under it, when it hovers just above it.
      const bottom = sizeNext.bottom ?? size.bottom;
      const others = obstaclesFor(shape, shapes);
      const under = others
        .filter((o) => Math.min(box.maxX, o.maxX) - Math.max(box.minX, o.minX) > TOUCH && Math.min(box.maxY, o.maxY) - Math.max(box.minY, o.minY) > TOUCH)
        .map((o) => o.top)
        .filter((top) => top <= bottom + 1 && bottom - top <= TOL_MM);
      const rest = under.length ? Math.max(...under) : bottom <= TOL_MM ? 0 : bottom;
      if (Math.abs(rest - bottom) > 0.5) {
        sizeNext.bottom = Math.round(rest);
        report.closed++;
      }

      // Across the plan: per axis, close the small gap or overlap to the nearest face; a board between two near faces
      // is cut to fit them.
      let cx = center.x;
      let cy = center.y;
      for (const axis of ['x', 'y'] as const) {
        const [min, max] = keys(axis);
        const { lo, hi } = facesAlong(box, others, axis);
        const dLo = lo === null ? null : lo - box[min];
        const dHi = hi === null ? null : hi - box[max];
        const small = (d: number | null): d is number => d !== null && Math.abs(d) > TOUCH && Math.abs(d) <= tol;
        const touching = (d: number | null) => d !== null && Math.abs(d) <= TOUCH;
        const loose = (d: number | null) => d !== null && Math.abs(d) > tol && Math.abs(d) <= 3 * tol;
        const square = step.rotation ?? rotation;
        if (isBoard(shape) && lo !== null && hi !== null && (small(dLo) || touching(dLo)) && (small(dHi) || touching(dHi)) && (small(dLo) || small(dHi)) && square % 90 === 0) {
          const spanMM = Math.round((hi - lo) / ppm);
          const key = (axis === 'x') === (square % 180 === 0) ? 'width' : 'depth';
          sizeNext[key] = spanMM;
          if (axis === 'x') cx = (lo + hi) / 2;
          else cy = (lo + hi) / 2;
          report.cut++;
          continue;
        }
        const pick = [dLo, dHi].filter(small).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
        if (pick !== undefined && !touching(dLo) && !touching(dHi)) {
          if (axis === 'x') cx += pick;
          else cy += pick;
          report.closed++;
        } else if (pick === undefined && (loose(dLo) || loose(dHi))) {
          report.leftGaps++;
        }
      }
      if (Math.abs(cx - center.x) > TOUCH || Math.abs(cy - center.y) > TOUCH) step.center = { x: cx, y: cy };
    }

    if (Object.keys(sizeNext).length) step.size = sizeNext;
    if (step.center || step.rotation !== undefined || step.size) report.steps.push(step);
  }
  return report;
}
