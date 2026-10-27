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
  /**
   * The flat's area is written on the sheet ("2 rok 50 kvm"). A sale plan says
   * it; a wall elevation does not, so with up to two stray views it is a plan.
   */
  writtenArea?: boolean;
}

/** A plan this rich is a plan, whatever else a shape on it resembles. */
const SURE_PLAN_ROOMS = 7;
/** With the flat's area written, this many stray views still leave it a plan. */
const WRITTEN_AREA_MAX_VIEWS = 2;

export function classifySheet({ rooms, views, fitsPlan, writtenArea = false }: SheetEvidence): SheetKind {
  if (rooms === 0) return views > 0 ? 'elevation' : 'none';
  if (views === 0) return 'plan';
  if (views <= 1 && (rooms >= SURE_PLAN_ROOMS || fitsPlan || writtenArea)) return 'plan';
  // A sale plan's stairs and wardrobe fronts can read as two views (Peab Borås 08); an elevation sheet
  // never writes a flat's area, and Jossi's kitchen sheet (two views) writes none.
  if (views <= WRITTEN_AREA_MAX_VIEWS && writtenArea) return 'plan';
  if (views >= 2 && rooms < SURE_PLAN_ROOMS && !fitsPlan) return 'elevation';
  return 'ask';
}
