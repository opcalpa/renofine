/**
 * What a drawing is, told from what the import's own detectors find in it
 * (BACKLOG import-one-door-ask-and-suggest): a plan, a wall elevation, or
 * neither (a sale plan with filled walls, a furniture sketch, a photo).
 *
 * Measured on Jossi's set and the sale-plan corpus (evals/lab/classify.mjs,
 * 2026-10-15): a plan sheet holds at most one shape that reads as a wall view
 * (a coincidence), and 7–11 rooms; an elevation sheet holds 2–5 views, and its
 * cabinets and tile grids also read as 4–6 small "rooms". So the views tell,
 * not the rooms. A flooring or ceiling sheet with few rooms is a plan when it
 * lies on the plan already drawn. Where both readings hold, the person is
 * asked, with two buttons.
 *
 * Pure: counts in, a kind out.
 */

export type SheetKind = 'plan' | 'elevation' | 'none' | 'ask';

export interface SheetEvidence {
  /** Plausible rooms at the suggested scale; 0 when no scale reads as a plan. */
  rooms: number;
  /** Wall views found at the sheet's best elevation scale. */
  views: number;
  /** The sheet lies on the plan already drawn (floor/el overlay). */
  fitsPlan: boolean;
}

/** A plan this rich is a plan, whatever else a shape on it resembles. */
const SURE_PLAN_ROOMS = 7;

export function classifySheet({ rooms, views, fitsPlan }: SheetEvidence): SheetKind {
  if (rooms === 0) return views > 0 ? 'elevation' : 'none';
  if (views === 0) return 'plan';
  if (views <= 1 && (rooms >= SURE_PLAN_ROOMS || fitsPlan)) return 'plan';
  if (views >= 2 && rooms < SURE_PLAN_ROOMS && !fitsPlan) return 'elevation';
  return 'ask';
}
