/**
 * A wall's top (omdömesmodellen 3 dec, Carl: kör): straight as before, sloping (a height at each end) or with a
 * rounded top corner (a radius at either end). It is still a wall: it divides rooms, carries things and is counted
 * in Mängder by the area under its top. `heightMM` stays the wall's highest point, so everything that only asks
 * "how high" (the ceiling, the camera, a cabinet's limit) keeps working.
 *
 * Along the wall, 0 is its start (x1, y1) and `length` its end, in mm.
 */

import type { FloorMapShape } from '../../types';

export const DEFAULT_WALL_TOP_MM = 2400;

export interface WallTop {
  /** Height at the wall's start and end, mm. */
  start: number;
  end: number;
  /** Radius of the top corner at the start and the end, mm (0 = sharp). */
  startRadius: number;
  endRadius: number;
}

export type WallEnd = 'start' | 'end';

export function wallTopOf(wall: Pick<FloorMapShape, 'heightMM' | 'wallTop'>): WallTop {
  const h = wall.heightMM ?? DEFAULT_WALL_TOP_MM;
  const t = wall.wallTop;
  return {
    start: t?.startMM ?? h,
    end: t?.endMM ?? h,
    startRadius: Math.max(0, t?.startRadiusMM ?? 0),
    endRadius: Math.max(0, t?.endRadiusMM ?? 0),
  };
}

/** True when the top is anything but straight. */
export function hasShapedTop(wall: Pick<FloorMapShape, 'heightMM' | 'wallTop'>): boolean {
  const t = wallTopOf(wall);
  return Math.abs(t.start - t.end) >= 1 || t.startRadius >= 1 || t.endRadius >= 1;
}

/** What is stored for a top: nothing when it is straight, so an ordinary wall stays as it was. */
export function wallTopFields(top: WallTop): { heightMM: number; wallTop: FloorMapShape['wallTop'] } {
  const heightMM = Math.round(Math.max(top.start, top.end));
  const straight = Math.abs(top.start - top.end) < 1 && top.startRadius < 1 && top.endRadius < 1;
  return {
    heightMM,
    wallTop: straight
      ? undefined
      : {
          startMM: Math.round(top.start),
          endMM: Math.round(top.end),
          ...(top.startRadius >= 1 ? { startRadiusMM: Math.round(top.startRadius) } : {}),
          ...(top.endRadius >= 1 ? { endRadiusMM: Math.round(top.endRadius) } : {}),
        },
  };
}

/**
 * The top of the piece t0–t1 (0–1 along the wall) of a cut wall: the slope's heights at the cuts, and a rounded
 * corner only on a piece that keeps the wall's own end (the cuts are straight).
 */
export function pieceTop(top: WallTop, t0: number, t1: number): WallTop {
  const at = (t: number) => top.start + (top.end - top.start) * t;
  return {
    start: at(t0),
    end: at(t1),
    startRadius: t0 <= 1e-6 ? top.startRadius : 0,
    endRadius: t1 >= 1 - 1e-6 ? top.endRadius : 0,
  };
}

type Pt = [number, number];

/**
 * The fillet in a top corner: from the corner, `down` runs along the wall's end, `along` along its top.
 * The radius is cut to what fits (`reach` along the top, the end's height down).
 */
function fillet(corner: Pt, along: Pt, radius: number, reach: number, steps: number): Pt[] {
  const down: Pt = [0, -1];
  const cos = down[0] * along[0] + down[1] * along[1];
  const theta = Math.acos(Math.max(-1, Math.min(1, cos)));
  if (radius < 1 || theta < 1e-3 || theta > Math.PI - 1e-3) return [corner];
  const tanHalf = Math.tan(theta / 2);
  const tangent = Math.min(radius / tanHalf, reach, corner[1]);
  const r = tangent * tanHalf;
  if (r < 1) return [corner];
  const bis: Pt = [down[0] + along[0], down[1] + along[1]];
  const bl = Math.hypot(bis[0], bis[1]);
  const dist = r / Math.sin(theta / 2);
  const centre: Pt = [corner[0] + (bis[0] / bl) * dist, corner[1] + (bis[1] / bl) * dist];
  const a: Pt = [corner[0] + down[0] * tangent, corner[1] + down[1] * tangent];
  const b: Pt = [corner[0] + along[0] * tangent, corner[1] + along[1] * tangent];
  const a0 = Math.atan2(a[1] - centre[1], a[0] - centre[0]);
  let a1 = Math.atan2(b[1] - centre[1], b[0] - centre[0]);
  // The short way round.
  while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI;
  while (a0 - a1 > Math.PI) a1 += 2 * Math.PI;
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const ang = a0 + ((a1 - a0) * i) / steps;
    out.push([centre[0] + r * Math.cos(ang), centre[1] + r * Math.sin(ang)]);
  }
  return out;
}

/**
 * The top edge as [along, height] points from the wall's start to its end: the end faces' tops, the corners'
 * arcs, the slope between. Always starts at along 0 and ends at `length`.
 */
export function topEdge(top: WallTop, length: number, steps = 10): Pt[] {
  if (length <= 0) return [[0, top.start], [0, top.end]];
  const run = Math.hypot(length, top.end - top.start);
  const dir: Pt = [length / run, (top.end - top.start) / run];
  const half = run / 2;
  const atStart = fillet([0, top.start], dir, top.startRadius, half, steps);
  const atEnd = fillet([length, top.end], [-dir[0], -dir[1]], top.endRadius, half, steps).reverse();
  return [...atStart, ...atEnd];
}

/** The height of the top at a place along the wall (the edge is single-valued along it). */
export function heightAlong(edge: Pt[], along: number): number {
  if (along <= edge[0][0]) return edge[0][1];
  for (let i = 1; i < edge.length; i++) {
    const [x0, y0] = edge[i - 1];
    const [x1, y1] = edge[i];
    if (along <= x1) return x1 - x0 < 1e-9 ? Math.max(y0, y1) : y0 + ((y1 - y0) * (along - x0)) / (x1 - x0);
  }
  return edge[edge.length - 1][1];
}

/** The area under the top between two places along the wall, mm². */
export function areaUnder(edge: Pt[], from: number, to: number): number {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const xs = [lo, ...edge.map((p) => p[0]).filter((x) => x > lo && x < hi), hi];
  let area = 0;
  for (let i = 1; i < xs.length; i++) area += ((heightAlong(edge, xs[i - 1]) + heightAlong(edge, xs[i])) / 2) * (xs[i] - xs[i - 1]);
  return area;
}

/** "h 1 200–2 400" for a sloping wall, "h 1 200" for a level one: the plan's thin text. */
export function heightText(top: WallTop): string {
  const lo = Math.round(Math.min(top.start, top.end));
  const hi = Math.round(Math.max(top.start, top.end));
  const f = (n: number) => n.toLocaleString('sv-SE');
  return hi - lo >= 1 ? `h ${f(lo)}–${f(hi)}` : `h ${f(hi)}`;
}
