/**
 * Where the resize grips of an object sit in 3D, and what a grip dragged to a
 * point makes of the object's size. Pure: scene millimetres in, millimetres
 * out (scene x = plan x, scene z = plan y, y up), so it is tested without a
 * canvas. useObjectResize turns the result into `objectSizeUpdates` through
 * the executor, the same way the wall view's grips do.
 *
 * - One grip on each front corner at the floor (width: mid the side it was
 *   seen through the front from above, blind review 21 okt), mid the front at
 *   the floor (depth; the back too when the object stands free), mid the
 *   top's front edge (height).
 * - An object hung on a wall above the floor: its side grips at its middle,
 *   where the eye finds them. It has no depth grip: on a wall cabinet the
 *   middle of the front is where you grab it to move it, and its depth is set
 *   in the panel.
 * - The lift (edge 'bottom'): on everything, an arrow over the middle of the
 *   top (drawn a little above it on the screen). Lifting changes no measure,
 *   so it is not one of the squares on the edges, where a thin board already
 *   has its depth and height grips on top of each other (omdömesmodellen 30
 *   nov: "lyft är en flytt, inte ett mått").
 */

export type GripEdge = 'left' | 'right' | 'front' | 'back' | 'top' | 'bottom';

export interface GripBox {
  centerX: number;
  centerY: number;
  width: number;
  depth: number;
  height: number;
  bottom: number;
  /** Plan rotation in degrees (canvas convention). */
  rotationDeg: number;
  /** The object it is, when a stop should name it. */
  id?: string;
}

export interface Grip {
  edge: GripEdge;
  at: [number, number, number];
}

/** Sizes step by this much while dragging (Cmd/Ctrl: free), as in the wall view. */
export const GRIP_STEP_MM = 50;

/** The object's own axes on the floor: x along its width, z out of its front. */
export function objectAxes(rotationDeg: number): { x: { x: number; z: number }; z: { x: number; z: number } } {
  const a = (-rotationDeg * Math.PI) / 180;
  return { x: { x: Math.cos(a), z: -Math.sin(a) }, z: { x: Math.sin(a), z: Math.cos(a) } };
}

/**
 * Above the floor (a wall cabinet, a shelf): it gets a grip under it that lifts
 * and lowers it. On a wall or not: a cabinet set down free still hangs (blind
 * review 21 okt: its lowest grip changed the depth when it was not on a wall).
 */
export const isHung = (box: GripBox) => box.bottom > 0;

export function gripPoints(box: GripBox, onWall: boolean): Grip[] {
  const { x, z } = objectAxes(box.rotationDeg);
  const hung = isHung(box);
  const y = hung ? box.bottom + box.height / 2 : box.bottom;
  const at = (ax: { x: number; z: number }, d: number, yy = y, front = 0): [number, number, number] => [
    box.centerX + ax.x * d + z.x * front,
    yy,
    box.centerY + ax.z * d + z.z * front,
  ];
  // Standing: on the front corners, where they are seen. Hung: mid each side, at its middle.
  const corner = hung ? 0 : box.depth / 2;
  const grips: Grip[] = [
    { edge: 'left', at: at(x, -box.width / 2, y, corner) },
    { edge: 'right', at: at(x, box.width / 2, y, corner) },
  ];
  if (!hung) grips.push({ edge: 'front', at: at(z, box.depth / 2) });
  // Against a wall the back stays on it; only a free object can grow backwards.
  if (!onWall) grips.push({ edge: 'back', at: at(z, -box.depth / 2) });
  // On the top's front edge, not its middle: seen from above the middle is where a hand grabs to move it.
  grips.push({ edge: 'top', at: at(z, box.depth / 2, box.bottom + box.height) });
  grips.push({ edge: 'bottom', at: liftPoint(box) });
  return grips;
}

/** The turn grip stands this far behind a free object's back edge, on the floor (mm). */
const TURN_OUT_MM = 220;

/**
 * Where the turn grip stands: behind the middle of the back, on the floor (Carl 30 nov: "vrida ... även i 3d").
 * On the floor even under a raised object, so it never sits on the lift arrow over the top.
 */
export function turnPoint(box: GripBox): [number, number, number] {
  const { z } = objectAxes(box.rotationDeg);
  const out = box.depth / 2 + TURN_OUT_MM;
  return [box.centerX - z.x * out, 0, box.centerY - z.z * out];
}

/**
 * The plan's turn rule, in 3D too: the angle follows the pointer round the centre, a soft magnet at every 45°,
 * Shift steps of 15°. Angles in degrees, the plan's convention (x right, y = scene z).
 */
/** Steps a turn goes in unless Cmd is held (Carl 8 dec: "vridning med 15 grader som default"; a sofa stood at 188°). */
export const TURN_STEP_DEG = 15;

export function turnedRotation(startRotation: number, startPointerDeg: number, pointerDeg: number, free: boolean): number {
  let r = startRotation + (pointerDeg - startPointerDeg);
  if (!free) r = Math.round(r / TURN_STEP_DEG) * TURN_STEP_DEG;
  return ((r % 360) + 360) % 360;
}

/** Where the lift arrow stands: over the middle of the top. */
export const liftPoint = (box: GripBox): [number, number, number] => [box.centerX, box.bottom + box.height, box.centerY];

const sideSign = (edge: GripEdge) => (edge === 'right' || edge === 'front' ? 1 : -1);
const isWidth = (edge: GripEdge) => edge === 'left' || edge === 'right';

/** A lift moves in whole centimetres (Carl 1 dec: "hoppar med typ 5cm intervaller ... borde vara hel cm"); a typed figure is exact. */
export const LIFT_STEP_MM = 10;

/** Round to the step unless free, never below `min`. */
export function stepMM(mm: number, free: boolean, min = GRIP_STEP_MM, step = GRIP_STEP_MM): number {
  return Math.max(min, free ? Math.round(mm) : Math.round(mm / step) * step);
}

/**
 * Where along the grip's own axis a floor point lies, mm from the object's
 * centre, signed so the grip's side is positive.
 */
export function reachOf(box: GripBox, edge: GripEdge, p: { x: number; z: number }): number {
  const axes = objectAxes(box.rotationDeg);
  const ax = isWidth(edge) ? axes.x : axes.z;
  return sideSign(edge) * ((p.x - box.centerX) * ax.x + (p.z - box.centerY) * ax.z);
}

/** A side grip at `reach` mm out from the centre: the span with the opposite side still (raw; the caller steps or snaps it). */
export function spanFromReach(box: GripBox, edge: GripEdge, reach: number): number {
  const half = (isWidth(edge) ? box.width : box.depth) / 2;
  return reach + half;
}

/** The centre (plan mm) that keeps the side opposite `edge` still at a new span. */
export function centreForSpan(box: GripBox, edge: GripEdge, span: number): { x: number; y: number } {
  const axes = objectAxes(box.rotationDeg);
  const ax = isWidth(edge) ? axes.x : axes.z;
  const was = isWidth(edge) ? box.width : box.depth;
  const shift = (sideSign(edge) * (span - was)) / 2;
  return { x: box.centerX + ax.x * shift, y: box.centerY + ax.z * shift };
}

/** A neighbour this close in height or across the object does not stop it (they only touch). */
const TOUCH_MM = 1;

/**
 * An object standing free, grown by a side or front/back grip: the largest
 * span (width or depth) before it runs into a neighbour on that side — the
 * same stop the wall view has along a wall (blind review 21 okt: a sofa
 * pulled wide went through the armchair and read as broken). Only neighbours
 * beside it count: in the band it sweeps, at a height it shares; one it
 * already overlaps does not stop it. Infinity when nothing is in the way.
 */
export function spanToNeighbour(box: GripBox, edge: GripEdge, others: GripBox[]): number {
  return neighbourStop(box, edge, others).room;
}

/** `spanToNeighbour` and which neighbour sets it: what the readout names when the side stops there. */
export function neighbourStop(box: GripBox, edge: GripEdge, others: GripBox[]): { room: number; id?: string } {
  const axes = objectAxes(box.rotationDeg);
  const along = isWidth(edge) ? axes.x : axes.z;
  const across = isWidth(edge) ? axes.z : axes.x;
  const half = (isWidth(edge) ? box.width : box.depth) / 2;
  const halfAcross = (isWidth(edge) ? box.depth : box.width) / 2;
  const sign = sideSign(edge);
  let room = Infinity;
  let id: string | undefined;
  for (const o of others) {
    if (o.bottom >= box.bottom + box.height - TOUCH_MM || o.bottom + o.height <= box.bottom + TOUCH_MM) continue;
    const oa = objectAxes(o.rotationDeg);
    let near = Infinity, lo = Infinity, hi = -Infinity;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const px = o.centerX + oa.x.x * (sx * o.width) / 2 + oa.z.x * (sz * o.depth) / 2 - box.centerX;
      const pz = o.centerY + oa.x.z * (sx * o.width) / 2 + oa.z.z * (sz * o.depth) / 2 - box.centerY;
      near = Math.min(near, sign * (px * along.x + pz * along.z));
      const c = px * across.x + pz * across.z;
      lo = Math.min(lo, c);
      hi = Math.max(hi, c);
    }
    if (hi <= -halfAcross + TOUCH_MM || lo >= halfAcross - TOUCH_MM) continue;
    if (near < half - TOUCH_MM) continue;
    if (near + half < room) {
      room = near + half;
      id = o.id;
    }
  }
  return { room, id };
}

/**
 * For an object on a wall: does the `left`/`right` grip move the object's end
 * along the wall (true) or its start? `wallDir` is the wall's direction on
 * the plan (start → end).
 */
export function gripMovesWallEnd(rotationDeg: number, edge: 'left' | 'right', wallDir: { x: number; y: number }): boolean {
  const { x } = objectAxes(rotationDeg);
  const out = sideSign(edge);
  return out * (x.x * wallDir.x + x.z * wallDir.y) > 0;
}

/** The words that name each grip's measure: "Bredd", "Djup", "Höjd", "över golvet". */
export interface GripWords {
  /** The hint on a custom object's size: double-click to type it. */
  typeSize?: string;
  width: string;
  depth: string;
  height: string;
  aboveFloor: string;
  /** The lift arrow's tip: what dragging it does. */
  lift?: string;
  /** The turn grip's tip. */
  turn?: string;
}

/** The text beside the grip while it is dragged: which measure, and how much ("Bredd 900 mm"). */
export function gripLabel(edge: GripEdge, mm: number, words: GripWords): string {
  const text = `${Math.round(mm).toLocaleString('sv-SE')} mm`;
  if (edge === 'bottom') return `${text} ${words.aboveFloor}`;
  const name = edge === 'top' ? words.height : edge === 'left' || edge === 'right' ? words.width : words.depth;
  return `${name} ${text}`;
}
