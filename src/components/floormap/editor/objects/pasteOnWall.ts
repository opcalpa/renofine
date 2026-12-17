/**
 * A paste onto a wall (Carl 17 dec: "styra vart inklistringen sker med musen genom att bara peka och vila musen mot det
 * jag vill klistra in objektet mot, eller klicka och markera en vägg och sedan klistra in mot den väggen, samma höjd som
 * det jag kopierat"). Things copied off a wall go onto the wall the pointer is on, or the wall that is marked: centred
 * where the pointer is along it, on the pointer's side, each at its own height and where it stood beside the others,
 * turned with the wall, and never into what already stands on it there. Pure.
 */
import type { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { getObjectDef, isUnifiedObjectShape, objectPlacement, wallEndInsetsMM, wallHalfThicknessMM, worldFromWallRelative } from './objectModel';
import { followLead, type Followed } from './followLead';
import { objectSize } from './objectSize';
import { slideAlongWall } from './settleMove';
import { unionBounds } from '../geometry/bounds';

type Point = { x: number; y: number };
type WallRel = NonNullable<FloorMapShape['wallRelative']>;

/** A wall to paste onto: where along it (mm from its start) and on which side (+1: its left, as perpendicular offsets). */
export interface WallTarget {
  wallId: string;
  alongMm: number;
  side: 1 | -1;
}

const lineOf = (w: FloorMapShape | undefined) => {
  const c = w?.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
  if (typeof c?.x1 !== 'number' || typeof c.y1 !== 'number' || typeof c.x2 !== 'number' || typeof c.y2 !== 'number') return null;
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  return len ? { x1: c.x1, y1: c.y1, ux: (c.x2 - c.x1) / len, uy: (c.y2 - c.y1) / len, len } : null;
};

/** The wall at `p` (world), within a hand of its face: where along it and on which side; null when none is that near. */
export function wallNear(p: Point, shapes: FloorMapShape[], planId: string | null, reachMm = 200): WallTarget | null {
  const ppm = worldPerMm();
  let best: WallTarget | null = null;
  let bestD = Infinity;
  for (const w of shapes) {
    if (w.type !== 'wall' || (planId && w.planId && w.planId !== planId)) continue;
    const l = lineOf(w);
    if (!l) continue;
    const along = ((p.x - l.x1) * l.ux + (p.y - l.y1) * l.uy) / ppm;
    if (along < 0 || along > l.len / ppm) continue;
    const across = ((p.x - l.x1) * -l.uy + (p.y - l.y1) * l.ux) / ppm;
    const d = Math.abs(across) - wallHalfThicknessMM(w);
    if (d > reachMm || d >= bestD) continue;
    bestD = d;
    best = { wallId: w.id, alongMm: along, side: across >= 0 ? 1 : -1 };
  }
  return best;
}

/** The marked wall as a target: where the pointer is along it, on the pointer's side (or the copied things' side). */
export function markedWall(wallId: string, pointer: Point | null, clipboard: FloorMapShape[], shapes: FloorMapShape[]): WallTarget | null {
  const wall = shapes.find((s) => s.id === wallId && s.type === 'wall');
  const l = lineOf(wall);
  if (!l) return null;
  const ppm = worldPerMm();
  const b = unionBounds(clipboard);
  const toward = pointer ?? (b ? { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 } : null);
  const along = pointer ? ((pointer.x - l.x1) * l.ux + (pointer.y - l.y1) * l.uy) / ppm : l.len / ppm / 2;
  const across = toward ? (toward.x - l.x1) * -l.uy + (toward.y - l.y1) * l.ux : 1;
  return { wallId, alongMm: Math.max(0, Math.min(l.len / ppm, along)), side: across >= 0 ? 1 : -1 };
}

/** Where each copied thing goes on the wall, in clipboard order; null when the clipboard holds nothing that hangs on a wall. */
export function pasteOntoWall(clipboard: FloorMapShape[], target: WallTarget, shapes: FloorMapShape[]): Followed[] | null {
  if (!clipboard.length || !clipboard.every(isUnifiedObjectShape)) return null;
  const onWall = clipboard.filter((s) => s.wallRelative?.wallId && getObjectDef(s)?.wallBehavior.attachesToWall);
  if (!onWall.length) return null;
  const wall = shapes.find((s) => s.id === target.wallId && s.type === 'wall');
  const l = lineOf(wall);
  if (!wall || !l) return null;
  const lead = onWall[0];
  const was = lead.wallRelative!;
  const size = objectSize(lead);
  if (!size) return null;
  const half = wallHalfThicknessMM(wall);
  const rel0: WallRel = { ...was, wallId: wall.id, perpendicularOffset: target.side > 0 ? half : -half - (size.depth ?? 0), distanceFromWallStart: target.alongMm - size.width / 2 };
  const from = objectPlacement(lead);
  const fromPlaced = { center: from.center, rotation: from.rotation, wallRelative: was };
  const place = (rel: WallRel) => {
    const at = worldFromWallRelative(rel, wall);
    if (!at) return null;
    const to = { center: at.center, rotation: at.rotation, wallRelative: rel };
    return clipboard.map((s) => {
      if (s.id === lead.id) return { id: s.id, ...to };
      const p = objectPlacement(s);
      return followLead({ id: s.id, width: objectSize(s)?.width, center: p.center, rotation: p.rotation, wallRelative: s.wallRelative ?? null }, fromPlaced, to, shapes);
    });
  };
  const first = place(rel0);
  if (!first) return null;
  // Centred on the pointer, kept inside the wall's ends, never into what stands on the wall there.
  const ppm = worldPerMm();
  const widths = new Map(clipboard.map((s) => [s.id, objectSize(s)?.width ?? 0]));
  const alongs = first.flatMap((f) => (f.wallRelative ? [f.wallRelative.distanceFromWallStart, f.wallRelative.distanceFromWallStart + (widths.get(f.id) ?? 0)] : []));
  const mid = (Math.min(...alongs) + Math.max(...alongs)) / 2;
  const insets = wallEndInsetsMM(wall, shapes.filter((s) => s.type === 'wall'));
  const lo = Math.min(...alongs) - mid + target.alongMm;
  const hi = Math.max(...alongs) - mid + target.alongMm;
  let shift = target.alongMm - mid;
  if (lo < insets.start) shift += insets.start - lo;
  else if (hi > l.len / ppm - insets.end) shift -= hi - (l.len / ppm - insets.end);
  let rel = { ...rel0, distanceFromWallStart: rel0.distanceFromWallStart + shift };
  const leadShape = { ...lead, wallRelative: rel } as FloorMapShape;
  rel = { ...rel, distanceFromWallStart: slideAlongWall(leadShape, rel, shapes, false).start };
  return place(rel);
}
