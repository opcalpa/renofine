/**
 * The box that selects in 3D (dom 11 dec, kort box-select-in-3d): Shift + drag draws a box on the screen, and the
 * things in it join the selection. Never a wall, floor, room or opening: in 3D the wall stands behind everything one
 * rings in, so the hand cannot leave it out. As on the plan, left to right takes what lies wholly in the box, right to
 * left everything it touches, judged on the thing's box as it shows on the screen. Only what is seen: a thing whose
 * middle stands behind a wall from the eye is not taken (the next room's furniture would come along).
 * Pure: the projection is passed in. Scene space in mm: x, y up, z = plan y.
 */
import type { FloorMapShape } from '../../types';
import type { SceneObject } from './sceneObjects';
import { objectAxes } from './objectGrips';
import { floorUnderHand } from './handOnFloor';

export interface P3 {
  x: number;
  y: number;
  z: number;
}

/** A point on the screen, px; `behind` when it lies behind the camera. */
export interface ScreenPoint {
  x: number;
  y: number;
  behind: boolean;
}

export interface ScreenRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** The eight corners of a thing's box, mm. */
export function boxCorners(o: SceneObject): P3[] {
  const { x: ax, z: az } = objectAxes(o.rotationDeg);
  const out: P3[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = o.centerX + ax.x * sx * (o.width / 2) + az.x * sz * (o.depth / 2);
      const z = o.centerY + ax.z * sx * (o.width / 2) + az.z * sz * (o.depth / 2);
      out.push({ x, y: o.bottom, z }, { x, y: o.bottom + o.height, z });
    }
  }
  return out;
}

/** Left to right: wholly inside. Right to left: touched. */
export const isCrossing = (startX: number, endX: number) => endX < startX;

/**
 * The things the box takes: ids of `objects`, in their order. `walls` are the scene's walls (mm); `eye` is the camera.
 */
export function boxPicks(
  objects: SceneObject[],
  rect: ScreenRect,
  crossing: boolean,
  project: (p: P3) => ScreenPoint,
  eye: P3,
  walls: FloorMapShape[],
): string[] {
  const minX = Math.min(rect.x1, rect.x2), maxX = Math.max(rect.x1, rect.x2);
  const minY = Math.min(rect.y1, rect.y2), maxY = Math.max(rect.y1, rect.y2);
  return objects
    .filter((o) => {
      const pts = boxCorners(o).map(project);
      if (pts.some((p) => p.behind)) return false;
      const bx1 = Math.min(...pts.map((p) => p.x)), bx2 = Math.max(...pts.map((p) => p.x));
      const by1 = Math.min(...pts.map((p) => p.y)), by2 = Math.max(...pts.map((p) => p.y));
      const inside = bx1 >= minX && bx2 <= maxX && by1 >= minY && by2 <= maxY;
      const touched = bx2 >= minX && bx1 <= maxX && by2 >= minY && by1 <= maxY;
      if (!(crossing ? touched : inside)) return false;
      const middle = { x: o.centerX, y: o.bottom + o.height / 2, z: o.centerY };
      return floorUnderHand(eye, middle, walls, 1) !== null;
    })
    .map((o) => o.id);
}

/** A part of a möbel brings the whole möbel, as a click does; in the möbel view (isolated) the parts are taken. */
export function withWholeFurniture(ids: string[], shapes: FloorMapShape[], isolated: boolean): string[] {
  if (isolated) return ids;
  const groups = new Set(shapes.filter((s) => ids.includes(s.id) && s.groupId).map((s) => s.groupId));
  const out = new Set(ids);
  for (const s of shapes) if (s.groupId && groups.has(s.groupId) && !s.locked) out.add(s.id);
  return [...out];
}
