/**
 * The hole a straight open fireplace makes in the wall behind it (dom 12 dec "Spisen sitter i väggen" § 1.3): the
 * firebox goes first through the breast's own depth, then on into the wall, leaving 50 mm of it. Never stored: every
 * view asks which fireplace stands with its back on a wall's face and draws the hole from that, so it follows the
 * fireplace when it moves and is gone when it is taken away. The wall is never split; its length and the room's
 * area stay.
 */
import type { FloorMapShape, LineCoordinates } from '../../types';
import { fireboxIntoWallMM, fireboxWidthAtWall } from '../../objectLibrary/grammar/buildingRules';
import { isCornerFireplace, isFireplace } from './hearth';
import { objectDimensionsMM, objectPlacement } from './objectModel';

type Pt = { x: number; y: number };

/** How far the back may stand off the wall's face and still be against it, and how far out of square, mm and degrees. */
const FACE_TOLERANCE_MM = 40;
const SQUARE_TOLERANCE_DEG = 3;

export interface FireplaceRecess {
  wallId: string;
  /** The wall's thickness, mm: what the firebox may go into. */
  wallBehindMM: number;
  /** How far the firebox goes into the wall, mm; 0 when the breast holds it all. */
  intoWallMM: number;
  /** The mouth of the hole on the wall's centre line, mm along the wall from its start. */
  fromMM: number;
  toMM: number;
  /** The face the hole opens on: 1 = the wall's normal side (-uy, ux), as a niche's. */
  side: 1 | -1;
}

/**
 * The wall a straight fireplace stands with its back against, and the hole its firebox makes in it; null for a
 * corner fireplace, a fireplace off every wall, or anything else. `ppm` is world units per mm.
 */
export function fireplaceRecess(shape: FloorMapShape, shapes: FloorMapShape[], ppm: number): FireplaceRecess | null {
  if (!isFireplace(shape) || isCornerFireplace(shape) || !(ppm > 0)) return null;
  const dims = objectDimensionsMM(shape);
  if (!dims) return null;
  const scale = (shape.metadata?.scale as number) || 1;
  const w = dims.width * scale, d = dims.depth * scale;
  const { center, rotation } = objectPlacement(shape);
  const r = (rotation * Math.PI) / 180;
  // The fireplace's own axes in mm: x along its back, y out into the room.
  const ax = { x: Math.cos(r), y: Math.sin(r) };
  const out = { x: -Math.sin(r), y: Math.cos(r) };
  const c = { x: center.x / ppm, y: center.y / ppm };
  const back = { x: c.x - (out.x * d) / 2, y: c.y - (out.y * d) / 2 };

  let best: FireplaceRecess | null = null;
  let bestOff = Infinity;
  for (const wall of shapes) {
    const lc = wall.coordinates as LineCoordinates | undefined;
    if (wall.type !== 'wall' || typeof lc?.x1 !== 'number') continue;
    if (shape.planId && wall.planId && wall.planId !== shape.planId) continue;
    const a = { x: lc.x1 / ppm, y: lc.y1 / ppm };
    const ex = lc.x2 / ppm - a.x, ey = lc.y2 / ppm - a.y;
    const len = Math.hypot(ex, ey);
    if (len < 1) continue;
    const u = { x: ex / len, y: ey / len };
    if (Math.abs(u.x * ax.x + u.y * ax.y) < Math.cos((SQUARE_TOLERANCE_DEG * Math.PI) / 180)) continue;
    const t = wall.thicknessMM || 150;
    const n = { x: -u.y, y: u.x };
    const rel = { x: back.x - a.x, y: back.y - a.y };
    const along = rel.x * u.x + rel.y * u.y;
    const across = rel.x * n.x + rel.y * n.y;
    // The back on the face toward the room it stands in, and the wall behind it.
    const side: 1 | -1 = out.x * n.x + out.y * n.y >= 0 ? 1 : -1;
    const off = Math.abs(across * side - t / 2);
    if (off > FACE_TOLERANCE_MM || along < 0 || along > len) continue;
    if (off >= bestOff) continue;
    bestOff = off;
    const half = fireboxWidthAtWall(w, d, t) / 2;
    const mid = (c.x - a.x) * u.x + (c.y - a.y) * u.y;
    best = {
      wallId: wall.id,
      wallBehindMM: t,
      intoWallMM: fireboxIntoWallMM(d, t),
      fromMM: Math.max(0, mid - half),
      toMM: Math.min(len, mid + half),
      side,
    };
  }
  return best;
}

/** The point `mm` along a wall's centre line, mm. */
export function alongWallMM(wall: FloorMapShape, mm: number, ppm: number): Pt | null {
  const lc = wall.coordinates as LineCoordinates | undefined;
  if (typeof lc?.x1 !== 'number') return null;
  const len = Math.hypot(lc.x2 - lc.x1, lc.y2 - lc.y1);
  if (!len) return null;
  const t = (mm * ppm) / len;
  return { x: (lc.x1 + (lc.x2 - lc.x1) * t) / ppm, y: (lc.y1 + (lc.y2 - lc.y1) * t) / ppm };
}
