/**
 * The worktops of a plan, counted from its base units — one calculation for
 * plan, 3D and Bänkskivedetaljer:
 *
 * - a ROW is base units turned the same way, edge to edge, against one wall
 *   (or, free in the room, standing on one back line);
 * - two rows BACK TO BACK are an island: one slab over both;
 * - a free row standing alone may have a bar overhang at its back;
 * - two rows meeting at a CORNER are one worktop in two pieces: the piece that
 *   only reaches into the other is cut back to its edge, so they meet at a
 *   joint instead of lying on top of each other.
 *
 * Each slab works in its own frame: `u` runs along the fronts (left to right as
 * you face them, as the wall view draws them), `n` points out of the fronts.
 * Lines and cut-outs are given in that frame, from the slab's centre.
 */

import type { SceneObject } from './sceneObjects';
import {
  WORKTOP_OVERHANG_FRONT_MM,
  worktopColor,
  worktopRuns,
  worktopThickness,
  type WallUnit,
  type WorktopSpec,
} from '../../elevation/worktops';

export interface SceneWorktop {
  /** The base units under this piece. */
  ids: string[];
  /** Every unit of the whole worktop (both pieces of an L, both rows of an island) — what Bänkskivedetaljer edits. */
  groupIds: string[];
  centerX: number;
  centerY: number;
  /** Underside above the floor, mm. */
  bottom: number;
  length: number;
  depth: number;
  thickness: number;
  /** Plan rotation in degrees, as the units'. */
  rotationDeg: number;
  color: string | null;
  spec?: WorktopSpec;
  /** The units' edges under the slab (joints, fronts, the line two rows meet on): [x1, y1, x2, y2], y + toward the front. */
  hidden: [number, number, number, number][];
  /** Sinks and hobs set into it. */
  /**
   * `fromLeftMM`: the cut-out's centre from the slab's left end as you face the fronts (c/c); `fromBackMM` its centre
   * from the slab's back edge; `id` the sink or hob it is cut for.
   */
  cutouts: { kind: 'sink' | 'hob'; widthMM: number; fromLeftMM: number; id: string; depthMM: number; fromBackMM: number; bowls?: number }[];
  /** A free row standing alone: its back can reach out as a bar. */
  canBar: boolean;
  /** Its back is against a wall: it can have a splashback there. */
  againstWall: boolean;
  /**
   * Where "Dela här" can cut it, from the piece's left end (as `cutouts`): a place where every row of cabinets under
   * it has a cabinet end (an island's two rows both). `cuts` is what is written, one per row it goes through.
   */
  joints: { fromLeftMM: number; cuts: WorktopSplit[] }[];
  /** The rows of cabinets under it (one; an island's two), each in its own frame: what "Slå ihop" pairs up. */
  rows: WorktopRow[];
}

/** One row of cabinets under a piece, along its own fronts (`lo`..`hi` along the row's own left-to-right). */
export interface WorktopRow {
  rot: number;
  ids: string[];
  spec?: WorktopSpec;
  lo: number;
  hi: number;
  /** Its back line, across the row: two rows meet at a joint only on the same line. */
  back: number;
  /** The row ends at a joint after this cabinet, at `hi`. */
  jointAfterId?: string;
}

type Pt = { x: number; y: number };
type Unit = WallUnit & { back: number };

interface Slab {
  rot: number;
  u: Pt;
  n: Pt;
  /** Along u: left and right edge. Along n: back and front edge. */
  a0: number;
  a1: number;
  o0: number;
  o1: number;
  free: boolean;
  merged: boolean;
  ids: string[];
  /** The units' footprints, as world corners. */
  rects: Pt[][];
  bottom: number;
  spec?: WorktopSpec;
  /** Its rows, with each cabinet's right end along the row's own u. */
  parts: (WorktopRow & { ends: { id: string; at: number; center: number }[] })[];
}

/** A joint closer to an end than this leaves a sliver no one would order, mm. */
const MIN_PIECE_MM = 100;

const norm = (deg: number) => ((Math.round(deg) % 360) + 360) % 360;
const frame = (rot: number) => {
  const th = (-rot * Math.PI) / 180;
  return { u: { x: Math.cos(th), y: -Math.sin(th) }, n: { x: Math.sin(th), y: Math.cos(th) } };
};
const dot = (p: Pt, v: Pt) => p.x * v.x + p.y * v.y;
const corners = (s: Slab): Pt[] =>
  [
    [s.a0, s.o0],
    [s.a1, s.o0],
    [s.a1, s.o1],
    [s.a0, s.o1],
  ].map(([a, o]) => ({ x: s.u.x * a + s.n.x * o, y: s.u.y * a + s.n.y * o }));
const range = (pts: Pt[], v: Pt): [number, number] => {
  const d = pts.map((p) => dot(p, v));
  return [Math.min(...d), Math.max(...d)];
};

/** Rows of base units, one slab each, before islands and corners are joined. */
function rows(objects: SceneObject[]): Slab[] {
  const groups = new Map<string, { rot: number; free: boolean; units: Unit[]; objs: Map<string, SceneObject> }>();
  for (const o of objects) {
    const rot = norm(o.rotationDeg);
    const { u, n } = frame(rot);
    const c = { x: o.centerX, y: o.centerY };
    const back = dot(c, n) - o.depth / 2;
    const key = `${o.wallId ?? `free:${Math.round(back / 50)}`}:${rot}`;
    const g = groups.get(key) ?? { rot, free: !o.wallId, units: [], objs: new Map() };
    g.units.push({
      id: o.id,
      leftMM: dot(c, u) - o.width / 2,
      widthMM: o.width,
      bottomMM: o.bottom,
      heightMM: o.height,
      depthMM: o.depth,
      spec: o.spec,
      worktop: o.worktop,
      back,
    });
    g.objs.set(o.id, o);
    groups.set(key, g);
  }

  const out: Slab[] = [];
  for (const { rot, free, units, objs } of groups.values()) {
    const { u, n } = frame(rot);
    for (const run of worktopRuns(units)) {
      const mine = units.filter((x) => x.id && run.ids.includes(x.id));
      const back = Math.min(...mine.map((x) => x.back));
      const ends = mine.map((x) => ({ id: x.id!, at: x.leftMM + x.widthMM, center: x.leftMM + x.widthMM / 2 }));
      const part = { rot, ids: run.ids, spec: run.spec, lo: run.leftMM, hi: run.leftMM + run.widthMM, back, jointAfterId: run.jointAfterId, ends };
      out.push({
        rot,
        u,
        n,
        a0: run.leftMM - (run.spec?.overhangLeftMM ?? 0),
        a1: run.leftMM + run.widthMM + (run.spec?.overhangRightMM ?? 0),
        o0: back,
        o1: back + run.depthMM + (run.spec?.overhangFrontMM ?? WORKTOP_OVERHANG_FRONT_MM),
        free,
        merged: false,
        ids: run.ids,
        rects: run.ids.map((id) => {
          const o = objs.get(id)!;
          const ou = frame(norm(o.rotationDeg));
          const c = { x: o.centerX, y: o.centerY };
          return [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ].map(([i, j]) => ({
            x: c.x + (ou.u.x * i * o.width + ou.n.x * j * o.depth) / 2,
            y: c.y + (ou.u.y * i * o.width + ou.n.y * j * o.depth) / 2,
          }));
        }),
        bottom: run.bottomMM,
        spec: run.spec,
        parts: [part],
      });
    }
  }
  return out;
}

/** How close two back lines must be to count as one, mm. */
const BACK_TOUCH_MM = 30;

/** Two rows back to back become one island slab, in the first row's frame. */
function joinIslands(slabs: Slab[]): Slab[] {
  const out = [...slabs];
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j];
      if ((a.rot - b.rot + 360) % 360 !== 180 || Math.abs(a.bottom - b.bottom) > 50) continue;
      const bc = corners(b);
      const [ba0, ba1] = range(bc, a.u);
      const [bo0, bo1] = range(bc, a.n);
      // Ends that only touch (the two halves of a cut island) are not back to back: more than a millimetre must overlap.
      if (Math.abs(bo1 - a.o0) > BACK_TOUCH_MM || Math.min(ba1, a.a1) - Math.max(ba0, a.a0) <= 1) continue;
      out[i] = {
        ...a,
        a0: Math.min(a.a0, ba0),
        a1: Math.max(a.a1, ba1),
        o0: bo0,
        merged: true,
        ids: [...a.ids, ...b.ids],
        rects: [...a.rects, ...b.rects],
        bottom: Math.max(a.bottom, b.bottom),
        spec: a.spec ?? b.spec,
        parts: [...a.parts, ...b.parts],
      };
      out.splice(j, 1);
      j = i;
    }
  }
  return out;
}

/**
 * Rows meeting at a corner: the piece that reaches only a little into the
 * other (its front overhang's worth) is cut back to the other's edge.
 * Returns the groups (indexes of pieces that make one worktop).
 */
function joinCorners(slabs: Slab[]): number[][] {
  const parent = slabs.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < slabs.length; i++) {
    for (let j = 0; j < slabs.length; j++) {
      if (i === j) continue;
      const a = slabs[i], b = slabs[j];
      const turn = (a.rot - b.rot + 360) % 360;
      if ((turn !== 90 && turn !== 270) || Math.abs(a.bottom - b.bottom) > 50) continue;
      // a's footprint in b's frame.
      const ac = corners(a);
      const [aa0, aa1] = range(ac, b.u);
      const [ao0, ao1] = range(ac, b.n);
      if (Math.min(ao1, b.o1) - Math.max(ao0, b.o0) <= 1) continue;
      const lo = Math.max(aa0, b.a0), hi = Math.min(aa1, b.a1);
      if (hi - lo <= 1) continue;
      // b's footprint in a's frame: how far a reaches into b along a.
      const [ba0, ba1] = range(corners(b), a.u);
      const aOverlap = Math.min(ba1, a.a1) - Math.max(ba0, a.a0);
      // Cut the piece that only reaches in by a little; the other runs through the corner.
      if (hi - lo > aOverlap) continue;
      if (lo <= b.a0 + 1) b.a0 = hi;
      else if (hi >= b.a1 - 1) b.a1 = lo;
      else continue;
      parent[find(j)] = find(i);
    }
  }
  const groups = new Map<number, number[]>();
  slabs.forEach((_, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), i]));
  return [...groups.values()];
}

/** Liang–Barsky: the part of a segment inside [x0, x1] × [y0, y1], or null. */
function clip(x1: number, y1: number, x2: number, y2: number, bx: number, by: number): [number, number, number, number] | null {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  for (const [p, q] of [[-dx, x1 + bx], [dx, bx - x1], [-dy, y1 + by], [dy, by - y1]]) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return null;
  }
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
}

/** The units' edges in the slab's frame, once each, without those lying on its own outline. */
function hiddenLines(s: Slab): SceneWorktop['hidden'] {
  const ca = (s.a0 + s.a1) / 2, co = (s.o0 + s.o1) / 2;
  const hx = (s.a1 - s.a0) / 2, hy = (s.o1 - s.o0) / 2;
  const local = (p: Pt) => ({ x: dot(p, s.u) - ca, y: dot(p, s.n) - co });
  const seen = new Set<string>();
  const out: SceneWorktop['hidden'] = [];
  const near = (a: number, b: number) => Math.abs(a - b) < 2;
  for (const r of s.rects) {
    const pts = r.map(local);
    for (let k = 0; k < 4; k++) {
      const p = pts[k], q = pts[(k + 1) % 4];
      const c = clip(p.x, p.y, q.x, q.y, hx, hy);
      if (!c) continue;
      const [x1, y1, x2, y2] = c;
      if (Math.hypot(x2 - x1, y2 - y1) < 5) continue;
      const onEdge = (near(x1, x2) && (near(Math.abs(x1), hx))) || (near(y1, y2) && near(Math.abs(y1), hy));
      if (onEdge) continue;
      const key = [Math.round(Math.min(x1, x2)), Math.round(Math.min(y1, y2)), Math.round(Math.max(x1, x2)), Math.round(Math.max(y1, y2))].join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push([x1, y1, x2, y2]);
    }
  }
  return out;
}

/** +1 when a row runs the slab's way, −1 when it faces the other way (an island's back row). */
const sense = (s: Slab, rot: number) => (dot(frame(rot).u, s.u) > 0 ? 1 : -1);

/**
 * Where a slab can be cut: each row's cabinet ends, kept only where every row that reaches that far has a cabinet end
 * too (an island is cut through both rows, never through a cabinet), and not closer than MIN_PIECE_MM to an end.
 */
function jointsOf(s: Slab): SceneWorktop['joints'] {
  const at = (p: Slab['parts'][number], t: number) => sense(s, p.rot) * t;
  const places = s.parts
    .flatMap((p) => p.ends.map((e) => at(p, e.at)))
    .filter((c) => c > s.a0 + MIN_PIECE_MM && c < s.a1 - MIN_PIECE_MM)
    .sort((x, y) => x - y)
    .filter((c, i, all) => i === 0 || c - all[i - 1] > 1);
  const out: SceneWorktop['joints'] = [];
  for (const c of places) {
    const cuts: WorktopSplit[] = [];
    let ok = true;
    for (const p of s.parts) {
      // Along the row's own left-to-right; a back row runs the other way, so its cut is at its own −c.
      const t = sense(s, p.rot) * c;
      if (t <= p.lo + 1 || t >= p.hi - 1) continue;
      const e = p.ends.find((x) => Math.abs(x.at - t) < 1);
      if (!e) {
        ok = false;
        break;
      }
      const leftIds = p.ends.filter((x) => x.center < t).map((x) => x.id);
      cuts.push({ afterId: e.id, leftIds, rightIds: p.ids.filter((id) => !leftIds.includes(id)) });
    }
    if (ok && cuts.length) out.push({ fromLeftMM: Math.round(c - s.a0), cuts });
  }
  return out;
}

export function sceneWorktops(objects: SceneObject[]): SceneWorktop[] {
  const slabs = joinIslands(rows(objects));
  // A free row standing alone: its back may reach out as a bar.
  for (const s of slabs) if (s.free && !s.merged) s.o0 -= s.spec?.overhangBackMM ?? 0;
  const groups = joinCorners(slabs);

  const fixtures = objects.filter((o) => o.spec?.kind === 'sink' || o.spec?.kind === 'hob');
  const out: SceneWorktop[] = [];
  for (const group of groups) {
    const pieces = group.map((i) => slabs[i]);
    const spec = pieces.find((p) => p.spec)?.spec;
    const groupIds = pieces.flatMap((p) => p.ids);
    for (const s of pieces) {
      const ca = (s.a0 + s.a1) / 2, co = (s.o0 + s.o1) / 2;
      const length = s.a1 - s.a0, depth = s.o1 - s.o0;
      const cutouts = fixtures
        .filter((f) => {
          const c = { x: f.centerX, y: f.centerY };
          return Math.abs(dot(c, s.u) - ca) < length / 2 && Math.abs(dot(c, s.n) - co) < depth / 2;
        })
        .sort((p, q) => dot({ x: p.centerX, y: p.centerY }, s.u) - dot({ x: q.centerX, y: q.centerY }, s.u))
        .map((f) => ({
          kind: f.spec!.kind as 'sink' | 'hob',
          widthMM: Math.round(f.width),
          fromLeftMM: Math.round(dot({ x: f.centerX, y: f.centerY }, s.u) - s.a0),
          id: f.id,
          depthMM: Math.round(f.depth),
          fromBackMM: Math.round(dot({ x: f.centerX, y: f.centerY }, s.n) - s.o0),
          bowls: f.spec!.kind === 'sink' ? (f.spec as { bowls?: number }).bowls : undefined,
        }));
      out.push({
        ids: s.ids,
        groupIds,
        centerX: s.u.x * ca + s.n.x * co,
        centerY: s.u.y * ca + s.n.y * co,
        bottom: s.bottom,
        length,
        depth,
        thickness: worktopThickness(spec),
        rotationDeg: s.rot,
        color: worktopColor(spec),
        spec,
        hidden: hiddenLines(s),
        cutouts,
        canBar: s.free && !s.merged && pieces.length === 1,
        againstWall: !s.free && !s.merged,
        joints: jointsOf(s),
        rows: s.parts.map(({ ends: _ends, ...r }) => r),
      });
    }
  }
  return out;
}

export interface WorktopCutList {
  pieces: { lengthMM: number; depthMM: number; cutouts: SceneWorktop['cutouts'] }[];
  splashbacks: { lengthMM: number; heightMM: number }[];
  thicknessMM: number;
  /** Running metres of top, the unit worktops are priced in. */
  totalLengthMM: number;
}

/** What is ordered from the stone or joinery supplier: each piece, its cut-outs, the splashbacks. */
export function worktopCutList(pieces: SceneWorktop[]): WorktopCutList {
  const splash = pieces[0]?.spec?.splashbackMM ?? 0;
  const round = (v: number) => Math.round(v);
  return {
    pieces: pieces.map((p) => ({ lengthMM: round(p.length), depthMM: round(p.depth), cutouts: p.cutouts })),
    splashbacks: splash > 0 ? pieces.filter((p) => p.againstWall).map((p) => ({ lengthMM: round(p.length), heightMM: splash })) : [],
    thicknessMM: pieces[0]?.thickness ?? 0,
    totalLengthMM: round(pieces.reduce((n, p) => n + p.length, 0)),
  };
}

/** What "Dela här" writes in one row: the joint on one cabinet, and no end overhang on either side of it. */
export interface WorktopSplit {
  afterId: string;
  leftIds: string[];
  rightIds: string[];
}

/** "Dela här" at `fromLeftMM` along the piece: the cut nearest the click (one per row), or null when there is none. */
export function splitWorktopAt(w: SceneWorktop, fromLeftMM: number): WorktopSplit[] | null {
  const j = [...w.joints].sort((p, q) => Math.abs(p.fromLeftMM - fromLeftMM) - Math.abs(q.fromLeftMM - fromLeftMM))[0];
  return j ? j.cuts : null;
}

/** Rows of two pieces that meet at a joint: same way, one ending where the other begins. */
function jointPairs(a: SceneWorktop, b: SceneWorktop) {
  const pairs: { left: WorktopRow; right: WorktopRow }[] = [];
  for (const x of [...a.rows, ...b.rows]) {
    if (!x.jointAfterId) continue;
    const mine = a.rows.includes(x) ? a : b;
    const other = mine === a ? b : a;
    const y = other.rows.find((r) => norm(r.rot) === norm(x.rot) && Math.abs(r.lo - x.hi) < 5 && Math.abs(r.back - x.back) < 30);
    if (y) pairs.push({ left: x, right: y });
  }
  return pairs;
}

/** Two pieces with a joint between them, if they are: same height, rows that meet. */
export function joinedAtJoint(a: SceneWorktop, b: SceneWorktop): boolean {
  if (a === b || Math.abs(a.bottom - b.bottom) > 50) return false;
  return jointPairs(a, b).length > 0;
}

/** The pieces sharing a joint with this one. */
export function piecesAtJoints(all: SceneWorktop[], w: SceneWorktop): SceneWorktop[] {
  return all.filter((x) => joinedAtJoint(w, x));
}

/**
 * "Slå ihop" two pieces at the joint between them: per row, the joint gone and one description on every cabinet,
 * the row's left piece's with its right piece's far end.
 */
export function joinWorktops(a: SceneWorktop, b: SceneWorktop): { afterId: string; ids: string[]; spec: WorktopSpec }[] | null {
  const pairs = jointPairs(a, b);
  if (!pairs.length) return null;
  return pairs.map(({ left, right }) => {
    const { jointAfter: _joint, ...spec } = { ...(left.spec ?? {}), overhangRightMM: right.spec?.overhangRightMM ?? 0 };
    return { afterId: left.jointAfterId!, ids: [...left.ids, ...right.ids], spec };
  });
}
