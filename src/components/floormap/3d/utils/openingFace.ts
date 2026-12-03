/**
 * The face of a wall the 3D camera sees, for reading an opening's gaps on it (dom 3 dec § 2.4: from the inside, on the
 * side you look at). The scene is in mm; the plan's walls are in plan units.
 */
import type * as THREE from 'three';
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { worldPerMm } from '../../editor/core/units';
import { sideSeenFrom, type OpeningFace } from '../../editor/geometry/openingResize';

export function faceSeenBy(wall: FloorMapShape, camera: THREE.Camera): OpeningFace {
  const ppm = worldPerMm();
  return { side: sideSeenFrom(wall, { x: camera.position.x * ppm, y: camera.position.z * ppm }), walls: planWalls(wall) };
}

/** The walls on the wall's own plan: those that can make its corners. */
export function planWalls(wall: FloorMapShape): FloorMapShape[] {
  return useFloorMapStore.getState().shapes.filter((s) => s.type === 'wall' && (!wall.planId || !s.planId || s.planId === wall.planId));
}
