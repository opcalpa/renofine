/**
 * The worktop over a run of base units. Each cabinet is drawn on its own, but
 * a kitchen has ONE worktop across the run, with the hob and sink set into it —
 * without it the wall view reads as boxes in a row with gaps between them.
 *
 * Works in wall millimetres: x from the wall's left edge as drawn, y from the floor.
 */

import { box } from '../objectLibrary/grammar/prims';
import type { GrammarSpec, Prim } from '../objectLibrary/grammar/types';
import { PLINTH_MM } from '../objectLibrary/grammar/rules';

export const WORKTOP_MM = 30;
/** Units closer than this belong to the same run (a filler strip, a rounding gap). */
const RUN_GAP_MM = 20;

export interface WallUnit {
  leftMM: number;
  widthMM: number;
  bottomMM: number;
  heightMM: number;
  spec?: GrammarSpec;
  /** Its plinth height (0 = on legs). */
  plinthMM?: number;
}

/** A base unit carries the worktop: standing on the floor, at counter height. */
export function isBaseUnit(u: WallUnit): boolean {
  if (u.bottomMM > 50 || u.heightMM < 700 || u.heightMM > 950) return false;
  const s = u.spec;
  return s?.kind === 'cabinet' || (s?.kind === 'appliance' && s.front === 'panel');
}

export interface Worktop {
  leftMM: number;
  widthMM: number;
  /** Underside of the worktop above the floor. */
  bottomMM: number;
}

/** Runs of units closer than RUN_GAP_MM, left to right. */
function runsOf(units: WallUnit[]): WallUnit[][] {
  const runs: WallUnit[][] = [];
  let end = -Infinity;
  for (const u of [...units].sort((a, b) => a.leftMM - b.leftMM)) {
    if (runs.length && u.leftMM <= end + RUN_GAP_MM) {
      runs[runs.length - 1].push(u);
      end = Math.max(end, u.leftMM + u.widthMM);
    } else {
      runs.push([u]);
      end = u.leftMM + u.widthMM;
    }
  }
  return runs;
}

/**
 * One plinth under each run of base units, instead of a piece under every
 * cabinet with a seam (and a gap at each appliance) between them. Its height
 * is the run's tallest plinth; units on legs (plinth 0) break the run.
 */
export function plinthPrims(units: WallUnit[], wallHeightMM: number): Prim[] {
  const onPlinth = units.filter((u) => isBaseUnit(u) && (u.plinthMM ?? PLINTH_MM) > 0);
  return runsOf(onPlinth)
    .filter((run) => run.length > 1)
    .map((run) => {
      const left = run[0].leftMM;
      const right = Math.max(...run.map((u) => u.leftMM + u.widthMM));
      const h = Math.max(...run.map((u) => u.plinthMM ?? PLINTH_MM));
      const inset = 30;
      return { t: 'rect', x: left + inset, y: wallHeightMM - h, w: right - left - 2 * inset, h, line: 'hair', fill: 'paper' } as Prim;
    });
}

export function worktopRuns(units: WallUnit[]): Worktop[] {
  const base = units.filter(isBaseUnit).sort((a, b) => a.leftMM - b.leftMM);
  const runs: Worktop[] = [];
  let cur: Worktop | null = null;
  for (const u of base) {
    const top = u.bottomMM + u.heightMM;
    if (cur && u.leftMM <= cur.leftMM + cur.widthMM + RUN_GAP_MM) {
      cur.widthMM = Math.max(cur.widthMM, u.leftMM + u.widthMM - cur.leftMM);
      cur.bottomMM = Math.max(cur.bottomMM, top);
    } else {
      cur = { leftMM: u.leftMM, widthMM: u.widthMM, bottomMM: top };
      runs.push(cur);
    }
  }
  return runs;
}

/** The worktops as prims in wall millimetres, origin at the wall's top-left (y down). */
export function worktopPrims(units: WallUnit[], wallHeightMM: number): Prim[] {
  return worktopRuns(units).map((r) =>
    box(r.widthMM, WORKTOP_MM, { x: r.leftMM, y: wallHeightMM - r.bottomMM - WORKTOP_MM }),
  );
}
