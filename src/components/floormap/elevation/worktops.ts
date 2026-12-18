/**
 * The worktop over a run of base units. Each cabinet is drawn on its own, but
 * a kitchen has ONE worktop across the run, with the hob and sink set into it —
 * without it the wall view reads as boxes in a row with gaps between them.
 *
 * Works in wall millimetres: x from the wall's left edge as drawn, y from the floor.
 */

import type { GrammarSpec, Prim } from '../objectLibrary/grammar/types';
import { PLINTH_MM } from '../objectLibrary/grammar/rules';
import type { PaintSpec } from '@/lib/paintColour';
import { SLAB_MATERIALS, slabMaterialColor, type SlabMaterial } from '../canvas/utils/slabMaterials';

export const WORKTOP_MM = 30;
/** Units closer than this belong to the same run (a filler strip, a rounding gap). */
const RUN_GAP_MM = 20;

/**
 * The few worktops people actually choose between (Carl 2026-10-13: motivated,
 * never overworked): the slab vocabulary less the painted board. Each has its
 * own look in plan and 3D, its colour and its usual thickness.
 */
/** Raw boards (plywood, MDF, chipboard) are what a box is built of, not a worktop's top. */
const NOT_WORKTOPS: readonly SlabMaterial[] = ['board', 'plywood', 'mdf', 'chipboard'];
export const WORKTOP_MATERIALS = SLAB_MATERIALS.filter((m) => !NOT_WORKTOPS.includes(m)) as Exclude<SlabMaterial, 'board' | 'plywood' | 'mdf' | 'chipboard'>[];
export type WorktopMaterial = (typeof WORKTOP_MATERIALS)[number];

/** Usual thickness, mm: stone is cut in 20 (Jossi's Bänkskiva.pdf), laminate and wood come in 30. */
export const WORKTOP_MATERIAL_THICKNESS: Record<WorktopMaterial, number> = {
  laminate: 30,
  marble: 20,
  stone: 20,
  wood: 30,
  steel: 30,
};

const isMaterial = (m: unknown): m is WorktopMaterial => typeof m === 'string' && (WORKTOP_MATERIALS as readonly string[]).includes(m);

/**
 * What the worktop over a run is. Stored on every base unit of the run
 * (`metadata.worktop`), so the run is still counted from its cabinets: move a
 * cabinet out and it takes the worktop's description with it.
 */
export interface WorktopSpec {
  material?: WorktopMaterial;
  color?: string;
  paint?: PaintSpec;
  thicknessMM?: number;
  /** Past the cabinet fronts. Only the plan and 3D show it. */
  overhangFrontMM?: number;
  /** Past the run's ends, as drawn in the wall view. */
  overhangLeftMM?: number;
  overhangRightMM?: number;
  /** A free-standing row's bar: how far the top reaches out past the backs. */
  overhangBackMM?: number;
  /** Stänkskiva: a strip of the same material up the wall behind it, mm high; 0 or missing = none. */
  splashbackMM?: number;
  /**
   * "Ingen bänkskiva här": set on ONE cabinet, it carries no worktop and breaks
   * the run there (a cabinet under a window sill, a 600 left over by itself).
   */
  none?: boolean;
  /**
   * "Dela här" (Carl 11 dec): the worktop has a joint at this cabinet's right end as you face it, and a new piece
   * starts after it. Read only: it lives in `metadata.worktopJoint` on that one cabinet, because the description is
   * written whole to every cabinet of a piece, and a joint copied there would cut at every cabinet.
   */
  jointAfter?: boolean;
}

export const SPLASHBACK_CHOICES = [0, 100, 150] as const;

export const WORKTOP_OVERHANG_FRONT_MM = 20;

export const worktopThickness = (s: WorktopSpec | undefined) =>
  s?.thicknessMM ?? (isMaterial(s?.material) ? WORKTOP_MATERIAL_THICKNESS[s.material] : WORKTOP_MM);
export const worktopColor = (s: WorktopSpec | undefined): string | null =>
  s?.color ?? slabMaterialColor(s?.material);

export function worktopOf(metadata: Record<string, unknown> | undefined): WorktopSpec | undefined {
  const w = metadata?.worktop;
  const spec = w && typeof w === 'object' ? (w as WorktopSpec) : undefined;
  const { jointAfter: _stray, ...rest } = spec ?? {};
  if (metadata?.worktopJoint === true) return { ...rest, jointAfter: true };
  return spec && 'jointAfter' in spec ? rest : spec;
}

export interface WallUnit {
  /** The shape it was read from, when there is one. */
  id?: string;
  leftMM: number;
  widthMM: number;
  bottomMM: number;
  heightMM: number;
  /** Out from the wall, mm. */
  depthMM?: number;
  spec?: GrammarSpec;
  /** Its plinth height (0 = on legs). */
  plinthMM?: number;
  worktop?: WorktopSpec;
}

/** A base unit carries the worktop: standing on the floor, at counter height. A loose piece of
 *  furniture (a dresser, a bedside table) is never one, whatever its height. */
export function isBaseUnit(u: WallUnit): boolean {
  if (u.bottomMM > 50 || u.heightMM < 700 || u.heightMM > 950) return false;
  const s = u.spec;
  return (s?.kind === 'cabinet' && !s.loose) || (s?.kind === 'appliance' && s.front === 'panel');
}

export interface Worktop {
  /** Over the base units only, without overhang. */
  leftMM: number;
  widthMM: number;
  /** Underside of the worktop above the floor. */
  bottomMM: number;
  /** The deepest unit under it. */
  depthMM: number;
  /** The units it rests on, left to right. */
  ids: string[];
  /** The leftmost unit's description that has one: the run's. */
  spec?: WorktopSpec;
  /** The run ends at a joint ("Dela här") after this unit; the next piece starts there. */
  jointAfterId?: string;
}

/** Past the run's ends beyond this, a worktop needs a leg or a bracket under it. */
export const OVERHANG_WARN_MM = 600;

/** Length as the snickare orders it: the run plus both end overhangs. */
export const worktopLength = (w: Worktop) =>
  w.widthMM + (w.spec?.overhangLeftMM ?? 0) + (w.spec?.overhangRightMM ?? 0);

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

/**
 * Under the counter: an appliance standing on the floor no higher than a base unit (an oven or a
 * freezer under the bench, a washer in the laundry row). The worktop runs over it as over a cabinet.
 */
export function isUnderCounter(u: WallUnit): boolean {
  return u.spec?.kind === 'appliance' && !isBaseUnit(u) && u.bottomMM <= 200 && u.bottomMM + u.heightMM <= 950;
}

/** Set into the worktop at counter height (a sink, a hob): the worktop is there, cabinet under it or not. */
const isSetIn = (u: WallUnit) => (u.spec?.kind === 'sink' || u.spec?.kind === 'hob') && u.bottomMM >= 700 && u.bottomMM <= 1000;

/**
 * The worktops over a wall's units, left to right. One row of cabinets is one worktop: an appliance
 * under the counter and a sink or hob set into it carry it across, so the demo's 3 600 row is one
 * 3 600 top and not 2 400 in three pieces (våg 4). A run needs at least one cabinet: a washer alone
 * gets no worktop.
 */
export function worktopRuns(units: WallUnit[]): Worktop[] {
  // A cabinet told "no worktop here" carries none, and the gap it leaves breaks the run.
  const under = units
    .filter((u) => !u.worktop?.none && (isBaseUnit(u) || isUnderCounter(u) || isSetIn(u)))
    .sort((a, b) => a.leftMM - b.leftMM);
  const runs: (Worktop & { cabinet: boolean })[] = [];
  let cur: (Worktop & { cabinet: boolean }) | null = null;
  // A joint after a cabinet: where the next piece starts, along the wall.
  let cut: number | null = null;
  for (const u of under) {
    const setIn = isSetIn(u);
    const past = cut !== null && u.leftMM >= cut - 1;
    if (cur && !past && u.leftMM <= cur.leftMM + cur.widthMM + RUN_GAP_MM) {
      // A sink or a hob across the joint stays in the piece it starts in, which still ends at the joint.
      cur.widthMM = Math.max(cur.widthMM, Math.min(u.leftMM + u.widthMM, cut ?? Infinity) - cur.leftMM);
    } else {
      cut = null;
      cur = { leftMM: u.leftMM, widthMM: u.widthMM, bottomMM: 0, depthMM: 0, ids: [], cabinet: false };
      runs.push(cur);
    }
    // A sink or a hob sits in the top: it neither holds it up nor sets its height.
    if (setIn) continue;
    // Whole mm: a unit lifted by its plinth can carry a float tail (920.0000000000001).
    cur.bottomMM = Math.max(cur.bottomMM, Math.round(u.bottomMM + u.heightMM));
    cur.depthMM = Math.max(cur.depthMM, u.depthMM ?? 0);
    cur.cabinet ||= isBaseUnit(u);
    if (u.id) cur.ids.push(u.id);
    // The joint is that cabinet's, not the piece's: the description handed on never carries it.
    const { jointAfter: _joint, ...own } = u.worktop ?? {};
    if (!cur.spec && Object.keys(own).length) cur.spec = own;
    if (u.worktop?.jointAfter && u.id) {
      cut = u.leftMM + u.widthMM;
      cur.jointAfterId = u.id;
    }
  }
  return runs.filter((r) => r.cabinet).map(({ cabinet: _cabinet, ...r }) => r);
}

/** The worktop's box in wall millimetres, origin at the wall's top-left (y down). */
export function worktopRect(r: Worktop, wallHeightMM: number) {
  const h = worktopThickness(r.spec);
  const left = r.spec?.overhangLeftMM ?? 0;
  return { x: r.leftMM - left, y: wallHeightMM - r.bottomMM - h, w: worktopLength(r), h };
}

/**
 * A worktop's fasning, read from the units under it: torn out when every one
 * of them is (the kitchen comes out), new when every one is new, else it stays.
 */
export function worktopPhase(unitPhases: readonly ('existing' | 'demolish' | 'new')[]): 'existing' | 'demolish' | 'new' {
  if (unitPhases.length && unitPhases.every((p) => p === 'demolish')) return 'demolish';
  if (unitPhases.length && unitPhases.every((p) => p === 'new')) return 'new';
  return 'existing';
}
