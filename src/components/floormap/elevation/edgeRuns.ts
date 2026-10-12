/**
 * The wall view pages through WALLS, not polygon edges.
 *
 * A room outline can break one wall into several edges: a pillar, a niche or a
 * notch around an appliance leaves the wall's face in pieces on the same line.
 * Edges that lie on one line and are backed by the same wall shape are one run,
 * one page in the view (Carl 2026-10-09: the kitchen's 5.6 m south wall showed
 * as an 82 cm "Vägg 23").
 *
 * Objects hang on a wall shape (wallRelative, mm from the wall's own start),
 * while the view is drawn along the room edge, which may start elsewhere and
 * run the other way. viewAlong/wallDistance convert between the two through a
 * world point, so an object lands where it stands whatever the wall's direction.
 */

export interface Pt {
  x: number;
  y: number;
}

export interface RunEdge {
  start: Pt;
  end: Pt;
  wallIds: string[];
}

const PARALLEL_COS = Math.cos((3 * Math.PI) / 180);

/** A return shorter than this (window reveal, pillar, niche step) is part of the walls beside it. */
export const MIN_PAGE_MM = 300;
/** An edge without a wall shorter than this, in a room with walls, is the side of a notch. */
export const MIN_UNWALLED_PAGE_MM = 600;
/** A wall backs an edge when both its ends lie this close to the edge's line. */
export const WALL_TOLERANCE_MM = 200;

export interface WallLine {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** A room edge sits at the wall's inner face, half this from its centreline. */
  thicknessMM?: number;
}

export interface WallPage {
  start: Pt;
  end: Pt;
  /** Index of the run's first polygon edge. */
  edgeIndex: number;
  /** Backing walls, most overlap first. */
  wallIds: string[];
}

/** Walls lying along an edge, most overlap first. Units: world, `pxPerMm` world per mm. */
export function wallsAlong(start: Pt, end: Pt, walls: WallLine[], pxPerMm: number): string[] {
  const L = Math.hypot(end.x - start.x, end.y - start.y);
  const ang = Math.atan2(end.y - start.y, end.x - start.x);
  const ux = (end.x - start.x) / (L || 1), uy = (end.y - start.y) / (L || 1);
  const matched: { id: string; overlap: number }[] = [];
  for (const w of walls) {
    const d = Math.abs(ang - Math.atan2(w.y2 - w.y1, w.x2 - w.x1));
    if (!(d < 0.2 || Math.abs(d - Math.PI) < 0.2 || Math.abs(d - 2 * Math.PI) < 0.2)) continue;
    const pr = [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }].map((p) => ({
      along: (p.x - start.x) * ux + (p.y - start.y) * uy,
      perp: Math.abs((p.x - start.x) * -uy + (p.y - start.y) * ux),
    }));
    const tol = Math.max(WALL_TOLERANCE_MM, (w.thicknessMM ?? 0) / 2 + 50) * pxPerMm;
    if (Math.max(pr[0].perp, pr[1].perp) > tol) continue;
    const overlap = Math.min(Math.max(pr[0].along, pr[1].along), L) - Math.max(Math.min(pr[0].along, pr[1].along), 0);
    if (overlap < 10 * pxPerMm) continue;
    matched.push({ id: w.id, overlap });
  }
  return matched.sort((a, b) => b.overlap - a.overlap).map((m) => m.id);
}

/** The pages of a room's wall view: one per wall run around its outline. */
export function wallPages(points: Pt[], walls: WallLine[], pxPerMm: number): WallPage[] {
  const edges = points
    .map((start, i) => ({ start, end: points[(i + 1) % points.length], index: i }))
    .filter((e) => Math.hypot(e.end.x - e.start.x, e.end.y - e.start.y) >= MIN_PAGE_MM * pxPerMm)
    .map((e) => ({ ...e, wallIds: wallsAlong(e.start, e.end, walls, pxPerMm) }));
  const anyWalled = edges.some((e) => e.wallIds.length > 0);
  const kept = edges.filter(
    (e) =>
      !anyWalled ||
      e.wallIds.length > 0 ||
      Math.hypot(e.end.x - e.start.x, e.end.y - e.start.y) >= MIN_UNWALLED_PAGE_MM * pxPerMm,
  );
  return collinearRuns(kept, WALL_TOLERANCE_MM * pxPerMm).map((run) => {
    const span = runSpan(run.map((i) => kept[i]));
    return { ...span, edgeIndex: kept[run[0]].index, wallIds: wallsAlong(span.start, span.end, walls, pxPerMm) };
  });
}

function unit(a: Pt, b: Pt): Pt {
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
}

/**
 * Group edges into runs: same direction, on one line (within `lineTol`, world
 * units) and sharing a backing wall. Returned in order of each run's first edge.
 */
export function collinearRuns(edges: RunEdge[], lineTol: number): number[][] {
  const runOf = new Array<number>(edges.length).fill(-1);
  const runs: number[][] = [];
  edges.forEach((e, i) => {
    if (runOf[i] >= 0) return;
    const run = [i];
    runOf[i] = runs.length;
    const u = unit(e.start, e.end);
    const walls = new Set(e.wallIds);
    if (walls.size) {
      for (let j = i + 1; j < edges.length; j++) {
        const o = edges[j];
        if (runOf[j] >= 0 || !o.wallIds.some((id) => walls.has(id))) continue;
        const v = unit(o.start, o.end);
        if (u.x * v.x + u.y * v.y < PARALLEL_COS) continue;
        const off = (p: Pt) => Math.abs((p.x - e.start.x) * -u.y + (p.y - e.start.y) * u.x);
        if (off(o.start) > lineTol || off(o.end) > lineTol) continue;
        run.push(j);
        runOf[j] = runs.length;
      }
    }
    runs.push(run);
  });
  return runs;
}

/** The span a run covers, along its first edge's direction. */
export function runSpan(edges: RunEdge[]): { start: Pt; end: Pt } {
  const first = edges[0];
  const u = unit(first.start, first.end);
  let lo = Infinity, hi = -Infinity;
  for (const e of edges) {
    for (const p of [e.start, e.end]) {
      const t = (p.x - first.start.x) * u.x + (p.y - first.start.y) * u.y;
      lo = Math.min(lo, t);
      hi = Math.max(hi, t);
    }
  }
  const at = (t: number) => ({ x: first.start.x + u.x * t, y: first.start.y + u.y * t });
  return { start: at(lo), end: at(hi) };
}

/** World point → mm along the view (from the edge's start). */
export function viewAlongMm(edge: { start: Pt; end: Pt }, p: Pt, pxPerMm: number): number {
  const u = unit(edge.start, edge.end);
  return ((p.x - edge.start.x) * u.x + (p.y - edge.start.y) * u.y) / pxPerMm;
}

/**
 * An object's left end in the view (mm from the edge start) → its
 * distanceFromWallStart on `wall`. The view runs along the edge; the wall may
 * run the other way, in which case the object's far end becomes its near end.
 */
export function wallDistanceMm(
  edge: { start: Pt; end: Pt },
  wall: { x1: number; y1: number; x2: number; y2: number },
  viewLeftMm: number,
  widthMm: number,
  pxPerMm: number,
): number {
  const u = unit(edge.start, edge.end);
  const mid = (viewLeftMm + widthMm / 2) * pxPerMm;
  const p = { x: edge.start.x + u.x * mid, y: edge.start.y + u.y * mid };
  const w = unit({ x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 });
  const centre = ((p.x - wall.x1) * w.x + (p.y - wall.y1) * w.y) / pxPerMm;
  return centre - widthMm / 2;
}

/** Which side of the wall line (+1 left normal, -1 right) a point lies on. */
export function sideOfWall(wall: { x1: number; y1: number; x2: number; y2: number }, p: Pt): 1 | -1 {
  const u = unit({ x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 });
  return (p.x - wall.x1) * -u.y + (p.y - wall.y1) * u.x >= 0 ? 1 : -1;
}

/** A point just inside the room from the middle of an edge. */
export function insideNear(edge: { start: Pt; end: Pt }, polygon: Pt[], step: number): Pt {
  const u = unit(edge.start, edge.end);
  const mid = { x: (edge.start.x + edge.end.x) / 2, y: (edge.start.y + edge.end.y) / 2 };
  const left = { x: mid.x - u.y * step, y: mid.y + u.x * step };
  const right = { x: mid.x + u.y * step, y: mid.y - u.x * step };
  return pointInPolygon(left, polygon) ? left : right;
}

function pointInPolygon(pt: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
