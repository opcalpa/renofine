/**
 * A room's sides, as an architect draws its interior elevations (dom 14 dec § 4b, rule "En rumssida är en vägg"):
 * every edge of the outline that faces the same way is one side, projected flat in the order you see it standing
 * in the room. A rectangular room has four sides however many steps, niches and wall objects it has; a wall more
 * than SLOPE_DEG off the room's axes is a side of its own.
 *
 * The parts of a side are its edges: where each lies along the side (mm from the left end, as you face it), how far
 * it lies in from the side's main plane (+ recessed, − standing out), which walls back it, and whether it is open
 * (no wall: a room boundary or a gap to the next room). Parts may overlap where one stands in front of another; the
 * view draws the nearest.
 *
 * Pure: the outline and the walls in, the sides out. Units: world in, mm out (`pxPerMm` world units per mm).
 */
import { wallsAlong, type WallLine } from './edgeRuns';

export interface Pt {
  x: number;
  y: number;
}

export type SideFacing = 'north' | 'east' | 'south' | 'west' | 'slope';

export interface SidePart {
  /** Index of the outline edge. */
  edgeIndex: number;
  /** mm from the side's left end, as you face it from inside the room. */
  fromMm: number;
  toMm: number;
  /** mm behind the side's main plane: + further away (a niche), − nearer (something standing out). */
  depthMm: number;
  /** Walls backing the part, most overlap first; empty = open. */
  wallIds: string[];
  /** The part's own ends in world units, left to right as you face it. */
  start: Pt;
  end: Pt;
}

export interface RoomSide {
  /** The way you look at it from inside the room (screen up = north). */
  facing: SideFacing;
  lengthMm: number;
  /** World points of the side's left and right ends, on its main plane. */
  start: Pt;
  end: Pt;
  parts: SidePart[];
}

/** An edge at most this far off the room's axes still belongs to the side it nearly faces. */
export const SLOPE_DEG = 10;
/** Edges shorter than this are the returns of a step, too short to count as a side on their own. */
export const MIN_SIDE_MM = 300;
/** A part shorter than this is a drawing seam, not a piece of wall. */
export const MIN_PART_MM = 50;

const ORDER: SideFacing[] = ['north', 'east', 'south', 'west'];

function insidePoly(p: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** The unit normal pointing out of the room from an edge: the way you look at it from inside. */
function outward(start: Pt, end: Pt, poly: Pt[]): Pt {
  const L = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  let n = { x: (end.y - start.y) / L, y: -(end.x - start.x) / L };
  const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  const probe = Math.min(20, L / 4);
  if (insidePoly({ x: mid.x + n.x * probe, y: mid.y + n.y * probe }, poly)) n = { x: -n.x, y: -n.y };
  return n;
}

/** The room's main axis, 0–90°: the direction of its longest edge folded into a quarter turn. */
function mainAxis(points: Pt[]): number {
  let best = 0, angle = 0;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L > best) { best = L; angle = Math.atan2(b.y - a.y, b.x - a.x); }
  });
  const q = Math.PI / 2;
  return ((angle % q) + q) % q;
}

export function roomSides(points: Pt[], walls: WallLine[], pxPerMm: number): RoomSide[] {
  if (points.length < 3) return [];
  const axis = mainAxis(points);
  const tol = (SLOPE_DEG * Math.PI) / 180;
  type Edge = { index: number; start: Pt; end: Pt; n: Pt; key: string; facing: SideFacing };
  const edges: Edge[] = [];
  points.forEach((start, index) => {
    const end = points[(index + 1) % points.length];
    if (Math.hypot(end.x - start.x, end.y - start.y) < 1e-6) return;
    const n = outward(start, end, points);
    // Turns from the main axis, in quarter turns; 0 = the normal points along the axis.
    const rel = Math.atan2(n.y, n.x) - axis;
    const k = Math.round(rel / (Math.PI / 2));
    const off = Math.abs(rel - k * (Math.PI / 2));
    if (off <= tol) {
      // Snap the quarter to a compass word with the snapped normal (screen up = north).
      const a = axis + k * (Math.PI / 2);
      const sx = Math.cos(a), sy = Math.sin(a);
      const facing: SideFacing = Math.abs(sy) >= Math.abs(sx) ? (sy < 0 ? 'north' : 'south') : sx > 0 ? 'east' : 'west';
      edges.push({ index, start, end, n: { x: sx, y: sy }, key: facing, facing });
    } else {
      edges.push({ index, start, end, n, key: `slope-${index}`, facing: 'slope' });
    }
  });

  const groups = new Map<string, Edge[]>();
  for (const e of edges) groups.set(e.key, [...(groups.get(e.key) ?? []), e]);

  const sides: RoomSide[] = [];
  for (const [, group] of groups) {
    const n = group[0].n;
    // Facing n, your right hand points this way (screen y down).
    const right = { x: -n.y, y: n.x };
    const along = (p: Pt) => p.x * right.x + p.y * right.y;
    const depth = (p: Pt) => p.x * n.x + p.y * n.y;
    const lo = Math.min(...group.flatMap((e) => [along(e.start), along(e.end)]));
    const hi = Math.max(...group.flatMap((e) => [along(e.start), along(e.end)]));
    const lengthMm = (hi - lo) / pxPerMm;
    if (lengthMm < MIN_SIDE_MM) continue;
    // The main plane: the depth the longest stretch of the side lies at.
    const byDepth = new Map<number, number>();
    for (const e of group) {
      const d = Math.round(depth(e.start) / pxPerMm);
      byDepth.set(d, (byDepth.get(d) ?? 0) + Math.abs(along(e.end) - along(e.start)));
    }
    const mainMm = [...byDepth.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const parts: SidePart[] = group
      .map((e) => {
        const [l, r] = along(e.start) <= along(e.end) ? [e.start, e.end] : [e.end, e.start];
        return {
          edgeIndex: e.index,
          fromMm: (along(l) - lo) / pxPerMm,
          toMm: (along(r) - lo) / pxPerMm,
          depthMm: Math.round(((depth(e.start) + depth(e.end)) / 2) / pxPerMm - mainMm),
          wallIds: wallsAlong(e.start, e.end, walls, pxPerMm),
          start: l,
          end: r,
        };
      })
      .filter((p) => p.toMm - p.fromMm >= MIN_PART_MM)
      .sort((a, b) => a.fromMm - b.fromMm || a.depthMm - b.depthMm);
    const onMain = (t: number) => ({ x: right.x * t + n.x * mainMm * pxPerMm, y: right.y * t + n.y * mainMm * pxPerMm });
    sides.push({ facing: group[0].facing, lengthMm, start: onMain(lo), end: onMain(hi), parts });
  }
  const rank = (s: RoomSide) => (s.facing === 'slope' ? 4 : ORDER.indexOf(s.facing));
  return sides.sort((a, b) => rank(a) - rank(b));
}
