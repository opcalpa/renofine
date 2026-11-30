/**
 * Arrow keys in 3D move the selection a little (object-move-too-easy-3d-2026-11-26, Carl 26 nov: "piltangenterna
 * försiktigt"): along the floor's axis nearest the camera's right and forward, so → moves it right on the screen
 * however the room is turned. 10 mm, Shift 100, Alt 1, as on the plan.
 */

/** The camera's view direction on the floor (scene x, z), registered by the 3D scene while it is open. */
let viewDir: (() => { x: number; z: number }) | null = null;
export function registerViewDir(fn: (() => { x: number; z: number }) | null): void {
  viewDir = fn;
}

const snap = (x: number, y: number): { x: number; y: number } =>
  Math.abs(x) >= Math.abs(y) ? { x: Math.sign(x) || 1, y: 0 } : { x: 0, y: Math.sign(y) || 1 };

/** The plan direction (x, y) an arrow moves in, seen through a camera looking along `dir` (scene x, z). */
export function arrowDirection(key: string, dir: { x: number; z: number }): { x: number; y: number } | null {
  const forward = snap(dir.x, dir.z);
  // Right of the view on a y-up floor: forward × up.
  const right = snap(-dir.z, dir.x);
  if (key === 'ArrowRight') return right;
  if (key === 'ArrowLeft') return { x: -right.x, y: -right.y };
  if (key === 'ArrowUp') return forward;
  if (key === 'ArrowDown') return { x: -forward.x, y: -forward.y };
  return null;
}

/** The step in mm: Alt 1, Shift 100, else 10. */
export const nudgeStepMM = (e: { altKey: boolean; shiftKey: boolean }): number => (e.altKey ? 1 : e.shiftKey ? 100 : 10);

/** Where the camera looks now, or null when no 3D scene is open. */
export const currentViewDir = (): { x: number; z: number } | null => viewDir?.() ?? null;
