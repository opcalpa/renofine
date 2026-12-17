/**
 * What the hand points at in 3D, for a small thing that stands on something (Carl 17 dec: "så att du kan klicka med
 * böckerna direkt på ett hyllplan så landar dom där, även enklare att dra upp ... böcker som råkat landa på golvet upp
 * till ett hyllplan"): the first board, top or wall the pointer's ray meets, and the top under that spot the thing would
 * stand on. The view gives the ray; the placement rule (settleMove, standOn) decides where it lands.
 *
 * Pure: three's millimetres along the ray (x, up, z = the plan's x, height, y), the plan's world units out.
 */
import type { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { CARRIES_FROM_MM, clearBoxOf, clearanceOthers, overOnPlan, wallClearBoxes, type ClearBox } from './objectClearance';

/**
 * Lower than this, a thing goes where the hand points (books, a lamp, a pot); a chair dragged past a table is not lifted
 * onto it, it goes round as before.
 */
export const SETS_DOWN_BELOW_MM = 400;
/** A board's front edge pointed at still counts as its top: the top may be this far over the point hit. */
const EDGE_MM = 30;
/** From a face the ray meets, this far back toward the eye is the spot looked for a top under. */
const BACK_MM = 40;

type V3 = [number, number, number];

/** A small thing standing on the floor or on something: it follows the surfaces the hand points at. */
export function setsDown(shape: FloorMapShape, shapes: FloorMapShape[], skip: ReadonlySet<string> = new Set()): boolean {
  const box = clearBoxOf(shape);
  if (!box || box.top - box.bottom >= SETS_DOWN_BELOW_MM) return false;
  if (box.bottom <= 0.5) return true;
  return clearanceOthers(shape, shapes, skip).some((o) => (o.top >= CARRIES_FROM_MM || o.carries) && Math.abs(o.top - box.bottom) < 2 && overOnPlan(box, o));
}

/** Where the ray enters `b` (mm along it), or null. */
function enter(o: V3, d: V3, b: ClearBox, k: number): number | null {
  const lo: V3 = [b.minX / k, b.bottom, b.minY / k];
  const hi: V3 = [b.maxX / k, b.top, b.maxY / k];
  let t0 = 0;
  let t1 = Infinity;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-9) {
      if (o[a] < lo[a] || o[a] > hi[a]) return null;
      continue;
    }
    const ta = (lo[a] - o[a]) / d[a];
    const tb = (hi[a] - o[a]) / d[a];
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
    if (t0 > t1) return null;
  }
  return t0;
}

/**
 * The spot (plan world units) and the top (mm) the ray points a thing onto: the first board, top or wall it meets, or the
 * floor; then the highest top under that spot no higher than the point hit. Null when it meets nothing.
 */
export function surfaceUnderRay(origin: V3, dir: V3, shape: FloorMapShape, shapes: FloorMapShape[], skip: ReadonlySet<string> = new Set()): { at: { x: number; y: number }; top: number } | null {
  const k = worldPerMm();
  const len = Math.hypot(...dir);
  if (len === 0) return null;
  const d: V3 = [dir[0] / len, dir[1] / len, dir[2] / len];
  const things = clearanceOthers(shape, shapes, skip).filter((o) => o.top >= CARRIES_FROM_MM || o.carries);
  const walls = wallClearBoxes(shapes, shape.planId ?? null);
  let t = d[1] < 0 ? -origin[1] / d[1] : Infinity;
  for (const b of [...things, ...walls]) {
    const hit = enter(origin, d, b, k);
    if (hit !== null && hit < t) t = hit;
  }
  if (!Number.isFinite(t)) return null;
  const back = Math.max(0, t - BACK_MM);
  const p: V3 = [origin[0] + d[0] * back, origin[1] + d[1] * t, origin[2] + d[2] * back];
  const spot = { x: p[0] * k, y: p[2] * k };
  let top = 0;
  for (const b of things) {
    const over = spot.x > b.minX && spot.x < b.maxX && spot.y > b.minY && spot.y < b.maxY;
    if (over && b.top <= p[1] + EDGE_MM && b.top > top) top = b.top;
  }
  return { at: spot, top };
}
