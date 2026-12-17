/**
 * A corner desk's return along the next wall (Carl 17 dec, hörnskrivbord): a desk stands on one wall, its L reaches
 * along the other. Where the return lies along that wall, so a built-in bookcase there opens round it as it does round
 * a desk on its own wall (builtinAround.ts), and neither stops the other (objectSnap.opensRound). Pure.
 */
import type { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { deskCornerOf, objectPlacement, wallHalfThicknessMM } from './objectModel';
import { objectSize } from './objectSize';

type Line = { x1: number; y1: number; x2: number; y2: number };
const lineOf = (w: FloorMapShape | undefined): Line | null => {
  const c = w?.coordinates as Partial<Line> | undefined;
  return typeof c?.x1 === 'number' && typeof c.y1 === 'number' && typeof c.x2 === 'number' && typeof c.y2 === 'number' ? (c as Line) : null;
};

/** How near the wall's face the return's outer side must be to stand against it, mm. */
const TOUCH_MM = 30;

/** Where a corner desk's return lies along `wallId`, mm from its start, on the `side` face; null when it does not reach it. */
export function deskReachAlong(desk: FloorMapShape, wallId: string, side: boolean, shapes: FloorMapShape[]): { from: number; to: number } | null {
  const l = deskCornerOf(desk.metadata?.deskCorner);
  const rel = desk.wallRelative;
  const size = objectSize(desk);
  if (!l || !rel?.wallId || rel.wallId === wallId || !size?.depth) return null;
  const own = lineOf(shapes.find((s) => s.id === rel.wallId));
  const wall = shapes.find((s) => s.id === wallId && s.type === 'wall');
  const other = lineOf(wall);
  if (!own || !other || !wall) return null;
  const k = worldPerMm();
  const { center, rotation } = objectPlacement(desk);
  const r = (rotation * Math.PI) / 180;
  const ux = { x: Math.cos(r), y: Math.sin(r) };
  // Its front: away from its own wall, on its side of it.
  const ol = Math.hypot(own.x2 - own.x1, own.y2 - own.y1);
  const sgn = rel.perpendicularOffset >= 0 ? 1 : -1;
  const front = { x: (-(own.y2 - own.y1) / ol) * sgn, y: ((own.x2 - own.x1) / ol) * sgn };
  const { width: w, depth: d } = { width: size.width, depth: size.depth };
  const arm = Math.min(l.bodyMM, w);
  const xs = l.side === 'right' ? [w - arm, w] : [0, arm];
  const corners = xs.flatMap((x) => [0, d].map((y) => ({ x: center.x + ((x - w / 2) * ux.x + (y - d / 2) * front.x) * k, y: center.y + ((x - w / 2) * ux.y + (y - d / 2) * front.y) * k })));
  const len = Math.hypot(other.x2 - other.x1, other.y2 - other.y1);
  if (!len) return null;
  const u = { x: (other.x2 - other.x1) / len, y: (other.y2 - other.y1) / len };
  const half = wallHalfThicknessMM(wall);
  const along = corners.map((p) => ((p.x - other.x1) * u.x + (p.y - other.y1) * u.y) / k);
  const across = corners.map((p) => ((p.x - other.x1) * -u.y + (p.y - other.y1) * u.x) / k);
  if (across.some((a) => (a >= 0) !== side)) return null;
  if (Math.min(...across.map(Math.abs)) - half > TOUCH_MM) return null;
  return { from: Math.min(...along), to: Math.max(...along) };
}
