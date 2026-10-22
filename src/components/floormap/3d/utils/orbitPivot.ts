/**
 * The point the 3D view turns about when you drag (SketchUp, Fusion): the thing under the cursor,
 * else the model's floor under it, else the model's middle. Never a spot of empty ground metres
 * beside the model (våg 4: "kameran vrider kring en punkt långt från modellen"). Pure, mm, y up.
 */

export interface P3 {
  x: number;
  y: number;
  z: number;
}

export interface PivotBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** A pivot closer than this (mm) to the camera, or above it, swings the view wildly. */
export const MIN_PIVOT_MM = 1000;

const dist = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function orbitPivot(camera: P3, hit: P3 | null, floor: P3 | null, bounds: PivotBounds | null): P3 | null {
  if (hit && hit.y < camera.y && dist(camera, hit) >= MIN_PIVOT_MM) return hit;
  const onModel = (p: P3) => !bounds || (p.x >= bounds.minX && p.x <= bounds.maxX && p.z >= bounds.minZ && p.z <= bounds.maxZ);
  if (floor && dist(camera, floor) >= MIN_PIVOT_MM && onModel(floor)) return floor;
  return bounds ? { x: (bounds.minX + bounds.maxX) / 2, y: 0, z: (bounds.minZ + bounds.maxZ) / 2 } : null;
}
