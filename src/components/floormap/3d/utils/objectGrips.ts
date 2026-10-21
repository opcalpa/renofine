/**
 * Where the resize grips of an object sit in 3D, and what a grip dragged to a
 * point makes of the object's size. Pure: scene millimetres in, millimetres
 * out (scene x = plan x, scene z = plan y, y up), so it is tested without a
 * canvas. useObjectResize turns the result into `objectSizeUpdates` through
 * the executor, the same way the wall view's grips do.
 *
 * - One grip mid each side (width), mid the front at the floor (depth; the
 *   back too when the object stands free), mid the top's front edge (height).
 * - An object hung on a wall above the floor: its side grips at its middle,
 *   where the eye finds them, and one mid the lower edge of its front (the
 *   underside's visible edge) that lifts and lowers it. It has no depth grip:
 *   on a wall cabinet the middle of the front is where you grab it to move
 *   it, and its depth is set in the panel.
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
  const at = (ax: { x: number; z: number }, d: number, yy = y): [number, number, number] => [
    box.centerX + ax.x * d,
    yy,
    box.centerY + ax.z * d,
  ];
  const grips: Grip[] = [
    { edge: 'left', at: at(x, -box.width / 2) },
    { edge: 'right', at: at(x, box.width / 2) },
  ];
  if (!hung) grips.push({ edge: 'front', at: at(z, box.depth / 2) });
  // Against a wall the back stays on it; only a free object can grow backwards.
  if (!onWall) grips.push({ edge: 'back', at: at(z, -box.depth / 2) });
  // On the top's front edge, not its middle: seen from above the middle is where a hand grabs to move it.
  grips.push({ edge: 'top', at: at(z, box.depth / 2, box.bottom + box.height) });
  if (hung) grips.push({ edge: 'bottom', at: at(z, box.depth / 2, box.bottom) });
  return grips;
}

const sideSign = (edge: GripEdge) => (edge === 'right' || edge === 'front' ? 1 : -1);
const isWidth = (edge: GripEdge) => edge === 'left' || edge === 'right';

/** Round to the step unless free, never below `min`. */
export function stepMM(mm: number, free: boolean, min = GRIP_STEP_MM): number {
  return Math.max(min, free ? Math.round(mm) : Math.round(mm / GRIP_STEP_MM) * GRIP_STEP_MM);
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
  width: string;
  depth: string;
  height: string;
  aboveFloor: string;
}

/** The text beside the grip while it is dragged: which measure, and how much ("Bredd 900 mm"). */
export function gripLabel(edge: GripEdge, mm: number, words: GripWords): string {
  const text = `${Math.round(mm).toLocaleString('sv-SE')} mm`;
  if (edge === 'bottom') return `${text} ${words.aboveFloor}`;
  const name = edge === 'top' ? words.height : edge === 'left' || edge === 'right' ? words.width : words.depth;
  return `${name} ${text}`;
}
