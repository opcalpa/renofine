/**
 * The skirting boards of a room in the 3D scene: the takeoff's runs along
 * each wall face (past doors, units with their own plinth and faces set to
 * "no skirting here") as thin boxes standing on the floor against the face.
 * Pure: plan shapes (world units) in, boards in scene mm out.
 */

import type { FloorMapShape } from '../../types';
import type { FaceTakeoff } from '../../editor/takeoff/roomTakeoff';
import { SKIRTING_THICKNESS_MM, type RoomSkirting } from '../../editor/geometry/roomSurfaces';

export interface SkirtingBoard {
  /** Centre on the floor, scene mm (x, z = the plan's y). */
  x: number;
  z: number;
  length: number;
  height: number;
  thickness: number;
  /** Rotation about the vertical, radians (three.js Y). */
  rotY: number;
}

type Line = { x1: number; y1: number; x2: number; y2: number };

export function skirtingBoards(faces: FaceTakeoff[], walls: FloorMapShape[], skirting: RoomSkirting, pixelsPerMm: number): SkirtingBoard[] {
  const boards: SkirtingBoard[] = [];
  const k = pixelsPerMm > 0 ? pixelsPerMm : 1;
  for (const face of faces) {
    const wall = walls.find((w) => w.id === face.wallId);
    const c = wall?.coordinates as Line | undefined;
    if (!wall || !c || typeof c.x1 !== 'number') continue;
    // In mm from here on.
    const ax = c.x1 / k, ay = c.y1 / k;
    const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / k;
    if (L === 0) continue;
    const ux = (c.x2 - c.x1) / k / L, uy = (c.y2 - c.y1) / k / L;
    // "front" is the side the normal (-uy, ux) points to (wallSides.ts).
    const s = face.side === 'front' ? 1 : -1;
    const nx = -uy * s, ny = ux * s;
    const off = (wall.thicknessMM ?? 100) / 2 + SKIRTING_THICKNESS_MM / 2;
    for (const [a, b] of face.skirtingRuns) {
      const mid = (a + b) / 2;
      boards.push({
        x: ax + ux * mid + nx * off,
        z: ay + uy * mid + ny * off,
        length: b - a,
        height: skirting.heightMM,
        thickness: SKIRTING_THICKNESS_MM,
        rotY: -Math.atan2(uy, ux),
      });
    }
  }
  return boards;
}
