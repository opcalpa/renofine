/**
 * Is what the vision model returned a plausible floor plan, or a template it
 * made up?
 *
 * On 2026-10-08 an A1 architect sheet came back as four identical 10 m²
 * squares plus the sheet's own frame as a 171 m² "Vardagsrum", and nothing
 * stopped it from landing on the canvas. A model that cannot read a drawing
 * does not say so — it returns something shaped like an answer. These rules
 * catch the shapes that answer takes, so the panel can say "I could not read
 * this" instead of drawing a guess.
 *
 * Pure and dependency-free on purpose: `node evals/check-plausibility.mjs`
 * imports this file directly (Node strips the types).
 */

export interface PlausibilityPoint {
  x: number;
  y: number;
}

export interface PlausibilityInput {
  /** Room polygons in millimetres. */
  rooms: Array<{ points: PlausibilityPoint[] }>;
  /** Number of walls returned — an empty answer is not a plan either. */
  wallCount: number;
  /** The drawing's own extent in millimetres (the whole image/sheet). */
  sheet: { widthMM: number; heightMM: number };
}

export type PlausibilityReason =
  | 'empty'
  | 'identical-rooms'
  | 'room-covers-sheet'
  | 'too-few-rooms'
  | 'uniform-squares';

export interface PlausibilityVerdict {
  ok: boolean;
  /** Every rule that fired, so a caller (or an eval) can say why. */
  reasons: PlausibilityReason[];
}

/** Sizes within this fraction of each other count as "the same". */
const SAME_SIZE_TOLERANCE = 0.02;
const MAX_SHEET_SHARE = 0.6;
const MIN_ROOMS_FOR_LARGE_PLAN = 3;
const LARGE_PLAN_M2 = 30;
const IDENTICAL_ROOMS_LIMIT = 3;

export function polygonAreaMM2(points: PlausibilityPoint[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

function bbox(points: PlausibilityPoint[]): { width: number; height: number } {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

function close(a: number, b: number): boolean {
  const big = Math.max(Math.abs(a), Math.abs(b));
  if (big === 0) return true;
  return Math.abs(a - b) / big <= SAME_SIZE_TOLERANCE;
}

function sameSize(a: { width: number; height: number }, b: { width: number; height: number }): boolean {
  return (
    (close(a.width, b.width) && close(a.height, b.height)) ||
    (close(a.width, b.height) && close(a.height, b.width))
  );
}

/** Four corners, every edge horizontal or vertical. */
function isAxisAlignedRect(points: PlausibilityPoint[]): boolean {
  if (points.length !== 4) return false;
  const { width, height } = bbox(points);
  const eps = Math.max(width, height) * SAME_SIZE_TOLERANCE;
  return points.every((p, i) => {
    const q = points[(i + 1) % points.length];
    return Math.abs(p.x - q.x) <= eps || Math.abs(p.y - q.y) <= eps;
  });
}

export function checkPlanPlausibility(input: PlausibilityInput): PlausibilityVerdict {
  const reasons: PlausibilityReason[] = [];
  const rooms = input.rooms.filter((r) => r.points && r.points.length >= 3);

  if (rooms.length === 0 && input.wallCount === 0) {
    return { ok: false, reasons: ['empty'] };
  }

  const boxes = rooms.map((r) => bbox(r.points));
  const areasM2 = rooms.map((r) => polygonAreaMM2(r.points) / 1_000_000);

  // (a) A model inventing a template repeats it. Real homes have two equal
  // bedrooms now and then — three identical rooms is a stamp.
  for (let i = 0; i < boxes.length; i++) {
    const twins = boxes.filter((b) => sameSize(b, boxes[i])).length;
    if (twins >= IDENTICAL_ROOMS_LIMIT) {
      reasons.push('identical-rooms');
      break;
    }
  }

  // (b) One "room" spanning most of the picture is the sheet frame or the
  // building outline, not a room.
  const sheetM2 = (input.sheet.widthMM * input.sheet.heightMM) / 1_000_000;
  if (sheetM2 > 0 && areasM2.some((a) => a > sheetM2 * MAX_SHEET_SHARE)) {
    reasons.push('room-covers-sheet');
  }

  // (c) A big plan read as one or two rooms has not been read.
  const totalM2 = areasM2.reduce((s, a) => s + a, 0);
  if (rooms.length < MIN_ROOMS_FOR_LARGE_PLAN && totalM2 > LARGE_PLAN_M2) {
    reasons.push('too-few-rooms');
  }

  // (d) Every room the same axis-aligned square: a grid, not a home.
  if (
    rooms.length >= 2 &&
    rooms.every((r, i) => isAxisAlignedRect(r.points) && close(boxes[i].width, boxes[i].height)) &&
    boxes.every((b) => sameSize(b, boxes[0]))
  ) {
    reasons.push('uniform-squares');
  }

  return { ok: reasons.length === 0, reasons };
}
