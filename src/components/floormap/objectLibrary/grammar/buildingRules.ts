/**
 * Building parts: a column and an open fireplace — the round end of a living
 * room and Jossi's chimney breast (Carl 2026-10-14). Not special walls: each
 * is an object, placed, moved and removed like any other. Same contract as
 * `rules.ts` — first prim is the silhouette.
 *
 * Their outline is intrinsic and follows the instance's size, so a column
 * given a new diameter stays round without anyone rounding its corners.
 */

import { seg } from './prims';
import type { GrammarDims, GrammarSpec, Prim } from './types';

export type BuildingSpec = Extract<GrammarSpec, { kind: 'pillar' | 'fireplace' | 'chimney' | 'loweredCeiling' }>;
export const isBuildingSpec = (spec: GrammarSpec): spec is BuildingSpec =>
  spec.kind === 'pillar' || spec.kind === 'fireplace' || spec.kind === 'chimney' || spec.kind === 'loweredCeiling';

type Pt = { x: number; y: number };
const ARC_STEPS = 24;

/** The plan outline in mm, origin top-left, y = 0 on the wall. Null = the plain box. */
export function buildingOutline(spec: GrammarSpec, { w, d }: GrammarDims): Pt[] | null {
  // A hot-water heater's tank is round in 3D too, like a column.
  if (spec.kind === 'pillar' || spec.kind === 'waterHeater') {
    if (spec.kind === 'waterHeater') return buildingOutline({ kind: 'pillar' }, { w, d });
    if (spec.half) {
      // Flat side on the wall, the round toward the room: rx = w/2, ry = d.
      const pts: Pt[] = [];
      for (let i = 0; i <= ARC_STEPS; i++) {
        const a = (Math.PI * i) / ARC_STEPS;
        pts.push({ x: w / 2 + (w / 2) * Math.cos(a), y: d * Math.sin(a) });
      }
      return pts;
    }
    const pts: Pt[] = [];
    for (let i = 0; i < ARC_STEPS * 2; i++) {
      const a = (Math.PI * i) / ARC_STEPS;
      pts.push({ x: w / 2 + (w / 2) * Math.cos(a), y: d / 2 + (d / 2) * Math.sin(a) });
    }
    return pts;
  }
  if (spec.kind === 'fireplace' && spec.corner) {
    // Back and left side against the two walls; the front corner cut at 45°.
    const cut = Math.min(w, d) * 0.55;
    return [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d - cut }, { x: w - cut, y: d }, { x: 0, y: d }];
  }
  return null;
}

const flat = (pts: Pt[]) => pts.flatMap((p) => [p.x, p.y]);

export function buildingPlan(spec: BuildingSpec, dims: GrammarDims): Prim[] {
  const { w, d } = dims;
  if (spec.kind === 'pillar') {
    return [{ t: 'poly', pts: flat(buildingOutline(spec, dims)!), closed: true, line: 'outline', fill: 'tone' }];
  }
  // Above the cut plane, as on every plan: its edge dashed, nothing in it.
  if (spec.kind === 'loweredCeiling') return [{ t: 'rect', x: 0, y: 0, w, h: d, line: 'hidden' }];
  if (spec.kind === 'chimney') {
    // Cut masonry, filled like the walls it belongs to (Killinge's black square); the flue a clear box in it.
    const f = Math.min(w, d) * 0.4;
    return [
      { t: 'rect', x: 0, y: 0, w, h: d, line: 'outline', fill: 'cut' },
      { t: 'rect', x: (w - f) / 2, y: (d - f) / 2, w: f, h: f, line: 'hair', fill: 'paper' },
    ];
  }
  if (spec.corner) {
    // The firebox opens on the cut face and narrows toward the corner behind it.
    const outline = buildingOutline(spec, dims)!;
    const cut = Math.min(w, d) * 0.55;
    const p1 = { x: w, y: d - cut }, p2 = { x: w - cut, y: d };
    const along = (t: number, deep = 0) => ({ x: p1.x + (p2.x - p1.x) * t - deep / Math.SQRT2, y: p1.y + (p2.y - p1.y) * t - deep / Math.SQRT2 });
    const deep = cut * 0.5;
    return [
      { t: 'poly', pts: flat(outline), closed: true, line: 'outline', fill: 'tone' },
      { t: 'poly', pts: flat([along(0.15), along(0.85), along(0.68, deep), along(0.32, deep)]), closed: true, line: 'hair', fill: 'paper' },
    ];
  }
  // The firebox: wide at the front, narrowing to the back, the flue behind it.
  const front = w * 0.6, rear = w * 0.36, depth = d * 0.55;
  return [
    { t: 'rect', x: 0, y: 0, w, h: d, line: 'outline', fill: 'tone' },
    { t: 'poly', pts: [(w - front) / 2, d, (w + front) / 2, d, (w + rear) / 2, d - depth, (w - rear) / 2, d - depth], closed: true, line: 'hair', fill: 'paper' },
    { t: 'circle', x: w / 2, y: d * 0.22, r: Math.min(w, d) * 0.1, line: 'hidden' },
  ];
}

export function buildingElevation(spec: BuildingSpec, { w, d: h }: GrammarDims): Prim[] {
  const out: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, line: 'outline', fill: 'tone' }];
  if (spec.kind === 'chimney' || spec.kind === 'loweredCeiling') return out;
  if (spec.kind === 'pillar') {
    // The round read the architect's way: hairlines closing in toward the edges.
    for (const a of [0.25, 0.5, 0.75].map((f) => f * Math.PI)) {
      const x = (w / 2) * (1 - Math.cos(a));
      if (Math.abs(x - w / 2) > 1) out.push(seg(x, 0, x, h), seg(w - x, 0, w - x, h));
    }
    return out;
  }
  // Mantel shelf across the top, the opening below it with a raised hearth.
  const mantel = Math.min(80, h * 0.07);
  const openW = w * 0.56, openH = Math.min(h * 0.5, 650), hearth = Math.min(120, h * 0.09);
  return [
    ...out,
    { t: 'rect', x: 0, y: h * 0.28, w, h: mantel, line: 'hair' },
    { t: 'rect', x: (w - openW) / 2, y: h - hearth - openH, w: openW, h: openH, r: Math.min(60, openW * 0.12), line: 'outline', fill: 'paper' },
    seg(0, h - hearth, w, h - hearth),
  ];
}
