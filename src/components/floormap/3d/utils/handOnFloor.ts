/**
 * The floor point the hand points at in 3D (dom 11 dec): where the pointer's ray meets the floor, unless a wall stands
 * in front of it. Pointing at a wall is pointing at the wall, never at the floor behind it, so a drag toward a wall stops
 * at the wall and only a hand on the floor of the next room takes the thing there. Glass is looked through.
 * Three.js space in mm: x, y up, z = plan y. Walls in world units (plan).
 */
import type { FloorMapShape, LineCoordinates } from '../../types';
import { isBoundary } from '../../utils/wallKind';
import { isGlassWall } from '../../utils/wallGlass';

interface P3 {
  x: number;
  y: number;
  z: number;
}

const WALL_TOP_MM = 2400;

/** The floor point (world units, plan) the hand is on, or null when a wall stands between the eye and it. */
export function floorUnderHand(eye: P3, floor: P3, walls: FloorMapShape[], ppm: number): { x: number; y: number } | null {
  const dx = floor.x - eye.x;
  const dz = floor.z - eye.z;
  for (const wall of walls) {
    if (wall.type !== 'wall' || wall.hidden || isBoundary(wall) || isGlassWall(wall)) continue;
    const c = wall.coordinates as LineCoordinates | undefined;
    if (typeof c?.x1 !== 'number') continue;
    const x1 = c.x1 / ppm, z1 = c.y1 / ppm;
    const ex = c.x2 / ppm - x1, ez = c.y2 / ppm - z1;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    // Sight line at t (0 eye … 1 floor), wall at u (0 … 1 along it).
    const t = ((x1 - eye.x) * ez - (z1 - eye.z) * ex) / den;
    const u = ((x1 - eye.x) * dz - (z1 - eye.z) * dx) / den;
    if (t <= 0 || t >= 1 || u < 0 || u > 1) continue;
    if (eye.y + t * (floor.y - eye.y) < (wall.heightMM || WALL_TOP_MM)) return null;
  }
  return { x: floor.x * ppm, y: floor.z * ppm };
}
