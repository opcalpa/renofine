/**
 * Wall graph — derived, never persisted.
 *
 * Walls are stored as centerline segments with thickness. This module merges
 * endpoints into junctions and computes a mitered outline polygon per wall so
 * corners and T-junctions render as clean joins instead of overlapping
 * rectangles. Memoized on the wall array identity (structural sharing from
 * the patch executor makes that cheap).
 */

import { FloorMapShape, LineCoordinates } from '../../types';
import { mmToWorld } from '../core/units';
import { WALL_SEGMENTS_PER_QUARTER, faceArc, filletAt, floorRadius, wallCornerRadiusMM, type Fillet } from './wallCorners';
import { roundPolygon } from './roundedCorners';
import { pointInPolygon } from './pointInPolygon';

export interface Point {
  x: number;
  y: number;
}

export interface Junction {
  id: string;
  at: Point;
  /** Wall ids + which end ('start' | 'end') meets here. */
  ends: { wallId: string; end: 'start' | 'end' }[];
}

export interface WallOutline {
  wallId: string;
  /**
   * Polygon in world coords: a quad [startLeft, endRight, endLeft, startRight],
   * with an arc in place of a corner point where the corner is rounded.
   */
  points: Point[];
}

export interface Face {
  /** Closed polygon (junction points on the walls' centrelines, first point not repeated). */
  points: Point[];
  /** Absolute area in world units². */
  area: number;
  centroid: Point;
  /**
   * The same loop at the walls' inner faces: each edge moved in by ITS wall's
   * half thickness. A room is measured here — a thick wall is not floor.
   */
  inner: Point[];
  innerArea: number;
  /** The loop is closed over a gap in the walls (`bridgedFaces` only). */
  bridged?: boolean;
}

export interface WallGraph {
  junctions: Junction[];
  junctionByWallEnd: Map<string, Junction>; // key `${wallId}:start|end`
  outlines: WallOutline[];
  /** Interior faces (closed wall loops) — the auto-detected rooms. */
  faces: Face[];
  /** Rounded corners: where two walls meet in a bend instead of a sharp corner. */
  fillets: Map<Junction, Fillet>;
}

const JUNCTION_MERGE_EPS = 0.5; // world units
/**
 * Ends this close are ONE corner where walls are drawn and grabbed: an
 * imported plan leaves ends 5–30 mm apart, which drew as overlapping boxes
 * and wedges instead of a mitred corner. Room detection keeps the strict
 * merge — rooms are rewritten from it, so it must not move under existing plans.
 */
export const WALL_WELD_MM = 30;
/** How far off a wall's centreline another wall's end may stop and still be a T. */
const T_JOIN_EPS = 1; // world units

const isWallShape = (s: FloorMapShape): s is FloorMapShape & { coordinates: LineCoordinates } =>
  s.type === 'wall' && !!s.coordinates && 'x1' in (s.coordinates as object);

interface WallSeg {
  id: string;
  a: Point;
  b: Point;
  halfWidth: number; // world units
  /** A shower wall or a half wall: drawn and joined like any wall, but it closes no room (wallKind 'partition'). */
  partition?: boolean;
  /** Radius set on each end (world units, the inside of the bend, 0 = sharp); railings and room boundaries have none. */
  radius?: { start: number; end: number };
  /** A room boundary: closes a room but has no body, so it never cuts a wall's end (wallKind 'boundary'). */
  boundary?: boolean;
  /** A glass wall: closes a room toward the outside, never splits one (wallKind 'glass', beslut 27 okt). */
  glass?: boolean;
}

/** The walls a room's loop may run along: all but partitions. */
const loopWalls = (walls: WallSeg[]) => walls.filter((w) => !w.partition);

/**
 * The rooms the walls close. A glass wall never splits a room: the floor runs on under a shower
 * screen and you see through it (a bathroom became 4,1 + 0,7 m², kvalitetsvarvet 22 okt). It still
 * closes a room where nothing else does, as glazing toward a balcony. So: the rooms without the glass,
 * and a room the glass closes only where no glass-free room already covers it.
 */
function roomFaces(walls: WallSeg[], bridgeReach: number, cornerAt?: CornerAt): Face[] {
  const all = loopWalls(walls);
  const withGlass = detectFaces(buildJunctions(all), all, bridgeReach, cornerAt);
  if (!all.some((w) => w.glass)) return withGlass;
  const solid = all.filter((w) => !w.glass);
  const withoutGlass = detectFaces(buildJunctions(solid), solid, bridgeReach, cornerAt);
  const covered = (f: Face) => withoutGlass.some((n) => pointInPolygon(f.centroid, n.points));
  return [...withoutGlass, ...withGlass.filter((f) => !covered(f))];
}

function buildJunctions(walls: WallSeg[], eps = JUNCTION_MERGE_EPS): Junction[] {
  const junctions: Junction[] = [];
  const find = (p: Point) =>
    junctions.find((j) => Math.hypot(j.at.x - p.x, j.at.y - p.y) < eps);
  for (const wall of walls) {
    for (const end of ['start', 'end'] as const) {
      const p = end === 'start' ? wall.a : wall.b;
      let junction = find(p);
      if (!junction) {
        junction = { id: `j${junctions.length}`, at: { ...p }, ends: [] };
        junctions.push(junction);
      }
      junction.ends.push({ wallId: wall.id, end });
    }
  }
  return junctions;
}

/** Angle of the wall pointing AWAY from the junction. */
function outwardAngle(wall: WallSeg, end: 'start' | 'end'): number {
  const from = end === 'start' ? wall.a : wall.b;
  const to = end === 'start' ? wall.b : wall.a;
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/**
 * Compute the two outline corner points where `wall` meets `junction`.
 * At a clean 2-wall corner the edges are intersected (miter); at free ends
 * and junctions of 3+ walls we fall back to a butt cap (no extension).
 */
function cornerPoints(
  wall: WallSeg,
  end: 'start' | 'end',
  junction: Junction,
  wallsById: Map<string, WallSeg>
): { left: Point; right: Point } {
  const at = junction.at;
  const theta = outwardAngle(wall, end); // direction away from junction
  const nx = -Math.sin(theta);
  const ny = Math.cos(theta);
  const hw = wall.halfWidth;

  const butt = {
    left: { x: at.x + nx * hw, y: at.y + ny * hw },
    right: { x: at.x - nx * hw, y: at.y - ny * hw },
  };

  // A room boundary has no body: it is never mitred, and a wall meeting it ends square, as if it
  // were not there (27 okt: an import's boundary at a sharp angle cut the wall's end into a slant
  // and drew its own outline as a black needle).
  if (wall.boundary) return butt;
  const others = junction.ends.filter((e) => !(e.wallId === wall.id && e.end === end) && !wallsById.get(e.wallId)?.boundary);
  if (others.length !== 1) return butt;

  const other = wallsById.get(others[0].wallId);
  if (!other) return butt;
  const phi = outwardAngle(other, others[0].end);

  // Nearly straight or fully overlapping — no miter needed/possible.
  let delta = phi - theta;
  while (delta <= -Math.PI) delta += 2 * Math.PI;
  while (delta > Math.PI) delta -= 2 * Math.PI;
  if (Math.abs(Math.abs(delta) - Math.PI) < 0.05 || Math.abs(delta) < 0.05) return butt;

  const onx = -Math.sin(phi);
  const ony = Math.cos(phi);
  const ohw = other.halfWidth;

  // Intersect corresponding offset edges. Our left edge pairs with the other
  // wall's right edge (both bound the same region between the two walls).
  const intersect = (p1: Point, d1: Point, p2: Point, d2: Point): Point | null => {
    const det = d1.x * d2.y - d1.y * d2.x;
    if (Math.abs(det) < 1e-9) return null;
    const t = ((p2.x - p1.x) * d2.y - (p2.y - p1.y) * d2.x) / det;
    return { x: p1.x + d1.x * t, y: p1.y + d1.y * t };
  };

  const dir = { x: Math.cos(theta), y: Math.sin(theta) };
  const odir = { x: Math.cos(phi), y: Math.sin(phi) };
  // A right angle needs at most √2 × the thicker wall; a sharp one is cut
  // short at that reach (a bevelled point, never a needle — and never the
  // butt cap's notch either).
  const MITER_LIMIT = Math.max(hw, ohw) * 2;

  const clamp = (p: Point | null, fallback: Point): Point => {
    if (!p) return fallback;
    const reach = Math.hypot(p.x - at.x, p.y - at.y);
    if (reach <= MITER_LIMIT) return p;
    const k = MITER_LIMIT / reach;
    return { x: at.x + (p.x - at.x) * k, y: at.y + (p.y - at.y) * k };
  };

  const left = clamp(
    intersect(
      { x: at.x + nx * hw, y: at.y + ny * hw },
      dir,
      { x: at.x - onx * ohw, y: at.y - ony * ohw },
      odir
    ),
    butt.left
  );
  const right = clamp(
    intersect(
      { x: at.x - nx * hw, y: at.y - ny * hw },
      dir,
      { x: at.x + onx * ohw, y: at.y + ony * ohw },
      odir
    ),
    butt.right
  );
  return { left, right };
}

/** Junctions lying on the wall's centreline between its ends, in order from `a`. */
function nodesAlong(wall: WallSeg, junctions: Junction[], aIdx: number, bIdx: number): number[] {
  const dx = wall.b.x - wall.a.x;
  const dy = wall.b.y - wall.a.y;
  const len2 = dx * dx + dy * dy;
  const len = Math.sqrt(len2);
  const hits: { idx: number; t: number }[] = [];
  junctions.forEach((j, idx) => {
    if (idx === aIdx || idx === bIdx) return;
    const t = ((j.at.x - wall.a.x) * dx + (j.at.y - wall.a.y) * dy) / len2;
    if (t * len < JUNCTION_MERGE_EPS || (1 - t) * len < JUNCTION_MERGE_EPS) return;
    const off = Math.abs((j.at.x - wall.a.x) * dy - (j.at.y - wall.a.y) * dx) / len;
    if (off < T_JOIN_EPS) hits.push({ idx, t });
  });
  return hits.sort((l, r) => l.t - r.t).map((h) => h.idx);
}

/**
 * Drops walls that end in the open (a half-wall standing into a room), and
 * whatever then hangs free behind them. They enclose nothing; left in, a room
 * whose wall they touch would trace in along them and back out — a spike.
 */
function pruneDangling(edges: { a: number; b: number }[]): void {
  for (;;) {
    const degree = new Map<number, number>();
    for (const e of edges) {
      degree.set(e.a, (degree.get(e.a) ?? 0) + 1);
      degree.set(e.b, (degree.get(e.b) ?? 0) + 1);
    }
    const before = edges.length;
    for (let i = edges.length - 1; i >= 0; i--) {
      if (degree.get(edges[i].a) === 1 || degree.get(edges[i].b) === 1) edges.splice(i, 1);
    }
    if (edges.length === before) return;
  }
}

/**
 * Removes T-feet that lie on a straight run of a room's outline (the far side
 * of the wall the T stands on). Only nodes the T split added — corners that
 * were already there stay, so rooms without a T keep their exact polygon.
 */
function dropTFeet(nodes: number[], junctions: Junction[], tNodes: Set<number>): number[] {
  return nodes.map((_, i) => i).filter((i) => {
    const n = nodes[i];
    if (!tNodes.has(n)) return true;
    const prev = junctions[nodes[(i - 1 + nodes.length) % nodes.length]].at;
    const p = junctions[n].at;
    const next = junctions[nodes[(i + 1) % nodes.length]].at;
    const cross = (p.x - prev.x) * (next.y - p.y) - (p.y - prev.y) * (next.x - p.x);
    const span = Math.hypot(next.x - prev.x, next.y - prev.y) || 1;
    return Math.abs(cross) / span > 0.01;
  });
}

/**
 * Points where two walls cross through each other's middles (an X). No wall
 * ends there, so no junction exists — without a node the crossing never
 * divides the room. Only for face detection; outlines keep the real junctions.
 */
function crossingPoints(walls: WallSeg[], junctions: Junction[]): Point[] {
  const points: Point[] = [];
  const known = (p: Point) =>
    [...junctions.map((j) => j.at), ...points].some(
      (q) => Math.hypot(q.x - p.x, q.y - p.y) < JUNCTION_MERGE_EPS,
    );
  for (let i = 0; i < walls.length; i++) {
    for (let k = i + 1; k < walls.length; k++) {
      const w = walls[i];
      const o = walls[k];
      const d1 = { x: w.b.x - w.a.x, y: w.b.y - w.a.y };
      const d2 = { x: o.b.x - o.a.x, y: o.b.y - o.a.y };
      const det = d1.x * d2.y - d1.y * d2.x;
      const len1 = Math.hypot(d1.x, d1.y);
      const len2 = Math.hypot(d2.x, d2.y);
      if (Math.abs(det) < 1e-9 * len1 * len2) continue;
      const t = ((o.a.x - w.a.x) * d2.y - (o.a.y - w.a.y) * d2.x) / det;
      const u = ((o.a.x - w.a.x) * d1.y - (o.a.y - w.a.y) * d1.x) / det;
      const inside = (f: number, len: number) => f * len > JUNCTION_MERGE_EPS && (1 - f) * len > JUNCTION_MERGE_EPS;
      if (!inside(t, len1) || !inside(u, len2)) continue;
      const p = { x: w.a.x + d1.x * t, y: w.a.y + d1.y * t };
      if (!known(p)) points.push(p);
    }
  }
  return points;
}

/** The loop with each point that sits on the one before it left out. */
function withoutRepeats(points: Point[]): Point[] {
  const out = points.filter((p, i) => {
    const prev = points[(i - 1 + points.length) % points.length];
    return i === 0 || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-6;
  });
  while (out.length > 3 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) <= 1e-6) out.pop();
  return out;
}

function signedArea(points: Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    sum += p.x * q.y - q.x * p.y;
  }
  return sum / 2;
}

/**
 * Moves each edge of a clockwise-on-screen loop (positive signed area, y
 * down) inward by its own distance; corners are where neighbouring moved
 * edges meet. A corner sharper than the walls allow is cut short, as in
 * the wall outlines, instead of shooting out as a needle.
 */
function insetPerEdge(points: Point[], dist: number[]): Point[] {
  const n = points.length;
  const lines = points.map((p, i) => {
    const q = points[(i + 1) % n];
    const L = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const dir = { x: (q.x - p.x) / L, y: (q.y - p.y) / L };
    // Positive signed area with y down: the interior is to the right of travel.
    const inward = { x: -dir.y, y: dir.x };
    const d = dist[i];
    return { p: { x: p.x + inward.x * d, y: p.y + inward.y * d }, dir };
  });
  return points.map((corner, i) => {
    const a = lines[(i - 1 + n) % n];
    const b = lines[i];
    const det = a.dir.x * b.dir.y - a.dir.y * b.dir.x;
    const limit = Math.max(dist[(i - 1 + n) % n], dist[i]) * 3;
    if (Math.abs(det) > 1e-9) {
      const t = ((b.p.x - a.p.x) * b.dir.y - (b.p.y - a.p.y) * b.dir.x) / det;
      const hit = { x: a.p.x + a.dir.x * t, y: a.p.y + a.dir.y * t };
      const reach = Math.hypot(hit.x - corner.x, hit.y - corner.y);
      if (reach <= limit) return hit;
      const k = limit / reach;
      return { x: corner.x + (hit.x - corner.x) * k, y: corner.y + (hit.y - corner.y) * k };
    }
    return b.p;
  });
}

/**
 * Planar face detection: walk half-edges always taking the sharpest turn in a
 * consistent direction; every interior region enclosed by walls comes out as
 * one face. The outer (unbounded) face is discarded by orientation sign, tiny
 * slivers by a minimum area.
 */
/**
 * Virtual edges over the gaps a loop has: a loose end to the nearest other
 * loose end, else to the nearest point on another wall's centre line, both
 * within `reach`. No wall is made; the edge has no thickness, so the room's
 * side there is open. Mutates `junctions` and `edges` (a wall the gap ends on
 * is split at that point).
 */
function bridgeGaps(
  junctions: Junction[],
  edges: { a: number; b: number; halfWidth: number; bridge?: boolean }[],
  tNodes: Set<number>,
  reach: number
): void {
  const degree = new Map<number, number>();
  for (const e of edges) {
    degree.set(e.a, (degree.get(e.a) ?? 0) + 1);
    degree.set(e.b, (degree.get(e.b) ?? 0) + 1);
  }
  const loose = [...degree].filter(([, d]) => d === 1).map(([n]) => n);
  const used = new Set<number>();
  const pairs: { a: number; b: number; d: number }[] = [];
  for (let i = 0; i < loose.length; i++) {
    for (let k = i + 1; k < loose.length; k++) {
      const p = junctions[loose[i]].at, q = junctions[loose[k]].at;
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d <= reach) pairs.push({ a: loose[i], b: loose[k], d });
    }
  }
  for (const pair of pairs.sort((l, r) => l.d - r.d)) {
    if (used.has(pair.a) || used.has(pair.b)) continue;
    used.add(pair.a);
    used.add(pair.b);
    edges.push({ a: pair.a, b: pair.b, halfWidth: 0, bridge: true });
  }
  for (const n of loose) {
    if (used.has(n)) continue;
    const p = junctions[n].at;
    let best: { edge: number; at: Point; d: number } | null = null;
    edges.forEach((e, idx) => {
      if (e.bridge || e.a === n || e.b === n) return;
      const a = junctions[e.a].at, b = junctions[e.b].at;
      const dx = b.x - a.x, dy = b.y - a.y;
      const L2 = dx * dx + dy * dy;
      if (L2 === 0) return;
      const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2;
      const L = Math.sqrt(L2);
      if (t * L < JUNCTION_MERGE_EPS || (1 - t) * L < JUNCTION_MERGE_EPS) return;
      const at = { x: a.x + dx * t, y: a.y + dy * t };
      const d = Math.hypot(p.x - at.x, p.y - at.y);
      if (d <= reach && (!best || d < best.d)) best = { edge: idx, at, d };
    });
    if (!best) continue;
    const hit = best as { edge: number; at: Point; d: number };
    used.add(n);
    const node = junctions.push({ id: `g${junctions.length}`, at: hit.at, ends: [] }) - 1;
    tNodes.add(node);
    const host = edges[hit.edge];
    edges.push({ a: node, b: host.b, halfWidth: host.halfWidth });
    host.b = node;
    edges.push({ a: n, b: node, halfWidth: 0, bridge: true });
  }
}

/** A face point's rounded corner, if one stands there: the bend and the room's radius in it. */
type CornerAt = (p: Point) => Fillet | null;

/** The room's floor follows a rounded corner as a concentric arc (wallCorners.floorRadius). */
function roundInner(points: Point[], inner: Point[], halfWidths: number[], cornerAt: CornerAt | undefined): Point[] {
  if (!cornerAt) return inner;
  const n = points.length;
  let any = false;
  const radii = points.map((p, i) => {
    const f = cornerAt(p);
    if (!f) return 0;
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    // Faces are traced with positive signed area: a convex corner turns the same way.
    const convex = (p.x - prev.x) * (next.y - p.y) - (p.y - prev.y) * (next.x - p.x) > 0;
    const r = floorRadius(f, convex, (halfWidths[(i - 1 + n) % n] + halfWidths[i]) / 2);
    if (r > 0) any = true;
    return r;
  });
  return any ? roundPolygon(inner, radii, WALL_SEGMENTS_PER_QUARTER) : inner;
}

function detectFaces(wallJunctions: Junction[], walls: WallSeg[], bridgeReach = 0, cornerAt?: CornerAt): Face[] {
  // Graph nodes = junctions plus X crossings; edges = walls between node indices.
  const crossings = crossingPoints(walls, wallJunctions).map(
    (at, i): Junction => ({ id: `x${i}`, at, ends: [] }),
  );
  const junctions = [...wallJunctions, ...crossings];
  const nodeIndex = new Map<Junction, number>();
  junctions.forEach((j, i) => nodeIndex.set(j, i));
  const findNode = (p: Point) =>
    junctions.findIndex((j) => Math.hypot(j.at.x - p.x, j.at.y - p.y) < JUNCTION_MERGE_EPS);

  interface Edge {
    a: number;
    b: number;
    halfWidth: number;
    bridge?: boolean;
  }
  const edges: Edge[] = [];
  const tNodes = new Set<number>(crossings.map((_, i) => wallJunctions.length + i));
  for (const wall of walls) {
    const a = findNode(wall.a);
    const b = findNode(wall.b);
    if (a === -1 || b === -1 || a === b) continue;
    // A wall that ends against the middle of this one (a T) is a node on it:
    // the edge is split there, or the new wall never divides the room.
    const along = nodesAlong(wall, junctions, a, b);
    along.forEach((n) => tNodes.add(n));
    const chain = [a, ...along, b];
    for (let i = 0; i < chain.length - 1; i++) edges.push({ a: chain[i], b: chain[i + 1], halfWidth: wall.halfWidth });
  }
  if (bridgeReach > 0) bridgeGaps(junctions, edges, tNodes, bridgeReach);
  pruneDangling(edges);

  // Per-node outgoing half-edges sorted by angle.
  const outgoing = new Map<number, { to: number; edgeIdx: number; angle: number }[]>();
  edges.forEach((edge, edgeIdx) => {
    for (const [from, to] of [
      [edge.a, edge.b],
      [edge.b, edge.a],
    ] as const) {
      const list = outgoing.get(from) ?? [];
      const p = junctions[from].at;
      const q = junctions[to].at;
      list.push({ to, edgeIdx, angle: Math.atan2(q.y - p.y, q.x - p.x) });
      outgoing.set(from, list);
    }
  });
  for (const list of outgoing.values()) list.sort((l, r) => l.angle - r.angle);

  const visited = new Set<string>();
  const faces: Face[] = [];

  edges.forEach((edge, edgeIdx) => {
    for (const [from, to] of [
      [edge.a, edge.b],
      [edge.b, edge.a],
    ] as const) {
      const startKey = `${edgeIdx}:${from}`;
      if (visited.has(startKey)) continue;

      const polygonNodes: number[] = [];
      const polygonEdges: number[] = [];
      let u = from;
      let v = to;
      let currentEdge = edgeIdx;
      let steps = 0;
      let ok = false;

      while (steps++ < edges.length * 2 + 4) {
        visited.add(`${currentEdge}:${u}`);
        polygonNodes.push(u);
        polygonEdges.push(currentEdge);
        // At v, arriving from u: pick the next outgoing half-edge just
        // before the reverse direction in angular order (sharpest turn).
        const list = outgoing.get(v)!;
        const backAngle = Math.atan2(
          junctions[u].at.y - junctions[v].at.y,
          junctions[u].at.x - junctions[v].at.x
        );
        // Index of the half-edge closest below backAngle (wrap around).
        let next = list[0];
        let bestDelta = Infinity;
        for (const cand of list) {
          let delta = backAngle - cand.angle;
          while (delta <= 0) delta += 2 * Math.PI;
          if (delta < bestDelta - 1e-12) {
            bestDelta = delta;
            next = cand;
          }
        }
        u = v;
        v = next.to;
        currentEdge = next.edgeIdx;
        if (u === from && v === to && currentEdge === edgeIdx) {
          ok = true;
          break;
        }
      }
      if (!ok || polygonNodes.length < 3) continue;

      const kept = dropTFeet(polygonNodes, junctions, tNodes);
      const points = kept.map((i) => ({ ...junctions[polygonNodes[i]].at }));
      if (points.length < 3) continue;
      // A dropped T-foot lies on the same line, so the edge leaving a kept node is its wall.
      const keptHalfWidths = kept.map((i) => edges[polygonEdges[i]].halfWidth);
      let signed = 0;
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        const q = points[(i + 1) % points.length];
        signed += p.x * q.y - q.x * p.y;
      }
      signed /= 2;
      // The walk turns to the next half-edge clockwise from where it came
      // from, so every bounded face is traced clockwise on screen (y down) —
      // positive signed area — and the unbounded outer face comes out
      // negative. (The opposite test looked right for a single loop, whose
      // inside and outside are the same polygon, but turned a plan of several
      // rooms into ONE room the size of the whole outline.)
      if (signed <= 0) continue;
      const area = Math.abs(signed);
      if (area < 100) continue; // < ~1 m² at standard scale — sliver guard is per-caller
      const centroid = {
        x: points.reduce((s, p) => s + p.x, 0) / points.length,
        y: points.reduce((s, p) => s + p.y, 0) / points.length,
      };
      // A wall cut at another wall's face (Rivs on part of a wall) puts its joint right on the room's
      // corner: one corner, not two, or the room grows an edge of no length.
      const inner = withoutRepeats(roundInner(points, insetPerEdge(points, keptHalfWidths), keptHalfWidths, cornerAt));
      const bridged = polygonEdges.some((i) => edges[i].bridge);
      faces.push({ points, area, centroid, inner, innerArea: Math.abs(signedArea(inner)), ...(bridged ? { bridged } : {}) });
    }
  });

  return faces;
}

function wallSegs(shapes: FloorMapShape[], planId: string | null): WallSeg[] {
  return shapes
    .filter((s) => isWallShape(s) && (!planId || s.planId === planId))
    .map((s) => {
      const c = s.coordinates as LineCoordinates;
      return {
        id: s.id,
        a: { x: c.x1, y: c.y1 },
        b: { x: c.x2, y: c.y2 },
        halfWidth: mmToWorld(s.thicknessMM ?? 100) / 2,
        ...(s.metadata?.wallKind === 'partition' ? { partition: true } : {}),
        ...(s.metadata?.wallKind === 'boundary' ? { boundary: true } : {}),
        ...(s.metadata?.wallKind === 'glass' ? { glass: true } : {}),
        ...(s.metadata?.wallKind !== 'railing' && s.metadata?.wallKind !== 'boundary'
          ? { radius: { start: mmToWorld(wallCornerRadiusMM(s, 'start')), end: mmToWorld(wallCornerRadiusMM(s, 'end')) } }
          : {}),
      };
    })
    .filter((w) => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) > JUNCTION_MERGE_EPS);
}

const unitAway = (wall: WallSeg, end: 'start' | 'end'): Point => {
  const a = outwardAngle(wall, end);
  return { x: Math.cos(a), y: Math.sin(a) };
};

/**
 * The rounded corners: a junction of exactly two walls (not a T, not a
 * cross) where either end has a radius. A bend may use a whole wall, or half
 * of it when the wall's other end is rounded too.
 */
function cornerFillets(junctions: Junction[], wallsById: Map<string, WallSeg>): Map<Junction, Fillet> {
  const wanted = new Map<Junction, number>();
  for (const j of junctions) {
    if (j.ends.length !== 2) continue;
    const [e1, e2] = j.ends;
    const w1 = wallsById.get(e1.wallId), w2 = wallsById.get(e2.wallId);
    // Either wall's radius rounds the corner; a railing or a room boundary is never round.
    if (!w1?.radius || !w2?.radius || w1.id === w2.id) continue;
    const r = Math.max(w1.radius[e1.end], w2.radius[e2.end]);
    if (r > 0) wanted.set(j, r);
  }
  const roundedEnds = new Set([...wanted.keys()].flatMap((j) => j.ends.map((e) => `${e.wallId}:${e.end}`)));
  const fillets = new Map<Junction, Fillet>();
  for (const [j, r] of wanted) {
    const [e1, e2] = j.ends;
    const w1 = wallsById.get(e1.wallId)!, w2 = wallsById.get(e2.wallId)!;
    const reach = ([[w1, e1.end], [w2, e2.end]] as const).map(([w, end]) => {
      const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
      return roundedEnds.has(`${w.id}:${end === 'start' ? 'end' : 'start'}`) ? L / 2 : L;
    }) as [number, number];
    const f = filletAt(j.at, unitAway(w1, e1.end), unitAway(w2, e2.end), r, [w1.halfWidth, w2.halfWidth], reach);
    if (f) fillets.set(j, f);
  }
  return fillets;
}

/**
 * One end's two corner chains, each from the seam to where the face runs
 * straight: the arc at a rounded corner, else the single mitred point.
 */
function endChains(
  wall: WallSeg,
  end: 'start' | 'end',
  junction: Junction,
  wallsById: Map<string, WallSeg>,
  fillets: Map<Junction, Fillet>,
): { left: Point[]; right: Point[] } {
  const sharp = cornerPoints(wall, end, junction, wallsById);
  const f = fillets.get(junction);
  if (!f) return { left: [sharp.left], right: [sharp.right] };
  const u = unitAway(wall, end);
  return {
    left: faceArc(f, u, wall.halfWidth) ?? [sharp.left],
    right: faceArc(f, u, -wall.halfWidth) ?? [sharp.right],
  };
}

/** The rounded corner standing at a face's point, if any (the room-detection graph welds less). */
function cornerLookup(fillets: Map<Junction, Fillet>): CornerAt | undefined {
  if (!fillets.size) return undefined;
  const list = [...fillets.values()];
  const weld = mmToWorld(WALL_WELD_MM);
  return (p) => list.find((f) => Math.hypot(f.at.x - p.x, f.at.y - p.y) < weld) ?? null;
}

function computeGraph(shapes: FloorMapShape[], planId: string | null): WallGraph {
  const walls = wallSegs(shapes, planId);
  const wallsById = new Map(walls.map((w) => [w.id, w]));
  const junctions = buildJunctions(walls, mmToWorld(WALL_WELD_MM));
  const junctionByWallEnd = new Map<string, Junction>();
  for (const junction of junctions) {
    for (const end of junction.ends) {
      junctionByWallEnd.set(`${end.wallId}:${end.end}`, junction);
    }
  }
  const fillets = cornerFillets(junctions, wallsById);

  const outlines: WallOutline[] = walls.map((wall) => {
    const startJ = junctionByWallEnd.get(`${wall.id}:start`)!;
    const endJ = junctionByWallEnd.get(`${wall.id}:end`)!;
    const start = endChains(wall, 'start', startJ, wallsById, fillets);
    const end = endChains(wall, 'end', endJ, wallsById, fillets);
    // Wind consistently: start.left/right are relative to the outward-from-start
    // direction; end corners to the opposite direction, so end.right continues
    // start.left's face. Each chain runs seam → straight face.
    return {
      wallId: wall.id,
      points: [...start.left, ...[...end.right].reverse(), ...end.left, ...[...start.right].reverse()],
    };
  });

  return {
    junctions,
    junctionByWallEnd,
    outlines,
    faces: roomFaces(walls, 0, cornerLookup(fillets)),
    fillets,
  };
}

/** How wide a gap a loop may be closed over to keep a room following its walls. */
export const BRIDGE_GAP_MM = 500;

let bridgedCache: { shapes: FloorMapShape[]; planId: string | null; faces: Face[] } | null = null;

/**
 * The faces again, with loops closed over gaps up to BRIDGE_GAP_MM. Only for
 * keeping a room that already followed its walls when one of them is moved
 * off the corner: never a source of new rooms (a stub wall near another wall
 * is a niche, not a room boundary).
 */
export function getBridgedFaces(shapes: FloorMapShape[], planId: string | null): Face[] {
  if (bridgedCache && bridgedCache.shapes === shapes && bridgedCache.planId === planId) return bridgedCache.faces;
  const walls = wallSegs(shapes, planId);
  const fillets = getWallGraph(shapes, planId).fillets;
  const faces = roomFaces(walls, mmToWorld(BRIDGE_GAP_MM), cornerLookup(fillets));
  bridgedCache = { shapes, planId, faces };
  return faces;
}

let cache: { shapes: FloorMapShape[]; planId: string | null; graph: WallGraph } | null = null;

export function getWallGraph(shapes: FloorMapShape[], planId: string | null): WallGraph {
  if (cache && cache.shapes === shapes && cache.planId === planId) return cache.graph;
  const graph = computeGraph(shapes, planId);
  cache = { shapes, planId, graph };
  return graph;
}
