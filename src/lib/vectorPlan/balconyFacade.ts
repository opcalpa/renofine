/**
 * The facade between a balcony and the home, on a read picture (BACKLOG
 * picture-import-broker-plan-corridor-kitchen-2026-10-25, "hålet vid balkongen").
 *
 * A broker's picture draws the balcony door as ONE thin line in the facade, the
 * glass seen from above, with the facade's hollow body on either side. The thin
 * pen is dropped before the rooms grow, so the living room grows right up to
 * the balcony along the door, and the cells cut the pier beside it in two: one
 * half floor, the other half nobody's. The room outline then gets a thin wall
 * on the door and none on the pier: a white step in the wall and a balcony
 * without door (Treor, 26 okt).
 *
 * Here the edge between a balcony and an indoor room is always facade: one wall
 * along the whole shared edge, standing on the line the picture draws all along
 * it (the balcony's face: the glass line and the pier's outer line are one
 * line), as deep as the facade body the rooms leave between them. Which side
 * the cut pier lands on varies with the picture's size (the app decodes Treor
 * smaller than the eval and the balcony got it), so the line places the wall,
 * not the outline. Where the room's face of the wall is undrawn, the facade
 * holds only its glass: that stretch, the longest per balcony, is the door.
 *
 * Pure, millimetres in and out.
 */

import type { Point } from './rooms.ts';
import { simplifyRing } from './simplifyRing.ts';

interface Seg { x1: number; y1: number; x2: number; y2: number; thicknessMm: number }
type Line = { x1: number; y1: number; x2: number; y2: number };
/** A balcony's door line, with the balcony it opens onto (its index in `balconies`). */
type Door = Line & { balcony: number };
type Drawn = (p: Point, along?: Point, reachMm?: number) => boolean;

/** Raster outlines step along slanted edges; flatten steps this small (as outlineWalls). */
const SIMPLIFY_MM = 60;
/** Ends of a side this far off one line are on it. */
const LINE_SLOP_MM = 60;
const SAMPLE_MM = 100;
/** An indoor room this far beyond the balcony's edge is across the facade. */
const REACH_MM = 400;
const REACH_STEP_MM = 20;
/** Shorter facade stretches are drawing slop. */
const MIN_RUN_MM = 400;
/** The facade's thickness when the picture shows no body (the room touches the balcony all along). */
const THIN_MM = 100;
const THICK_MM = 350;
/** A balcony door is at least this wide (as markBalconyDoors)… */
const DOOR_MIN_MM = 600;
/** …and no wider than this: a longer undrawn face is a glazed facade, its windows the model's to find. */
const DOOR_MAX_MM = 2400;
/**
 * The balcony's face line is looked for this far inside its outline (a balcony that grew into the
 * cut pier, Treor in the app), and no further out than a line's own reach: an outline that stops
 * short of the facade leaves the rest as the facade's depth.
 */
const FACE_SHIFT_MM = 250;
const FACE_OUT_MM = 40;
/** The room's face of the wall is looked for from this far off the balcony's face (clear of its glass line)… */
const FACE_FROM_MM = 100;
/** …to this far past the facade's depth… */
const FACE_PAST_MM = 100;
/** …in steps this fine, each asking for a line within this reach (narrow: two lines a facade apart stay two). */
const FACE_STEP_MM = 20;
const FACE_REACH_MM = 20;
const SQUARE_SIN = Math.sin((5 * Math.PI) / 180);

function insidePoly(p: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Distance from p to the line through a and b. */
function offLine(p: Point, a: Point, b: Point): number {
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / L;
}

/**
 * A notch or bump in a side, shallower than a facade, is the cut pier landing on the balcony's side
 * (Treor in the app): out and back by the same short step, and the side carries on along its line.
 * Dropped, so the side stays one stretch, measured from the line the side runs on.
 */
function flattenNotches(poly: Point[]): Point[] {
  const pts = [...poly];
  for (let changed = true; changed && pts.length > 5; ) {
    changed = false;
    for (let i = 0; i < pts.length && pts.length > 5; i++) {
      const at = (k: number) => pts[(i + k) % pts.length];
      const [p0, p1, p2, p3, p4, p5] = [0, 1, 2, 3, 4, 5].map(at);
      const step = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
      const out = { x: p2.x - p1.x, y: p2.y - p1.y }, back = { x: p4.x - p3.x, y: p4.y - p3.y };
      if (step(p1, p2) > THICK_MM || step(p3, p4) > THICK_MM) continue;
      // Out and back: the two steps point opposite ways and end on the side's line again.
      if (out.x * back.x + out.y * back.y >= 0) continue;
      if (offLine(p4, p0, p1) > LINE_SLOP_MM || offLine(p5, p0, p1) > LINE_SLOP_MM) continue;
      const drop = new Set([1, 2, 3, 4].map((k) => (i + k) % pts.length));
      const kept = pts.filter((_, k) => !drop.has(k));
      pts.splice(0, pts.length, ...kept);
      changed = true;
      break;
    }
  }
  return pts;
}

interface Sample { t: number; gap: number }
interface Edge { a: Point; u: Point; n: Point; L: number; runs: Sample[][] }

/** The stretches of each balcony edge with an indoor room across it, and how far across. */
function facadeEdges(balcony: Point[], indoor: Point[][]): Edge[] {
  const poly = flattenNotches(simplifyRing(balcony, SIMPLIFY_MM));
  if (poly.length < 3) return [];
  let signed = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    signed += p.x * q.y - q.x * p.y;
  }
  const out = signed > 0 ? -1 : 1;
  const edges: Edge[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < MIN_RUN_MM) continue;
    let u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    if (Math.abs(u.y) < SQUARE_SIN) u = { x: Math.sign(u.x), y: 0 };
    else if (Math.abs(u.x) < SQUARE_SIN) u = { x: 0, y: Math.sign(u.y) };
    const n = { x: -u.y * out, y: u.x * out };
    const runs: Sample[][] = [];
    let run: Sample[] = [];
    for (let t = SAMPLE_MM / 2; t < L; t += SAMPLE_MM) {
      let gap = -1;
      for (let d = 0; d <= REACH_MM; d += REACH_STEP_MM) {
        const q = { x: a.x + u.x * t + n.x * (d + REACH_STEP_MM / 2), y: a.y + u.y * t + n.y * (d + REACH_STEP_MM / 2) };
        if (indoor.some((r) => insidePoly(q, r))) { gap = d; break; }
      }
      if (gap >= 0) run.push({ t, gap });
      else if (run.length) { runs.push(run); run = []; }
    }
    if (run.length) runs.push(run);
    edges.push({ a, u, n, L, runs: runs.filter((r) => r.length * SAMPLE_MM >= MIN_RUN_MM) });
  }
  return edges;
}

/**
 * Where the balcony's face runs, as an offset from its outline (+ toward the home): the line the
 * picture draws along most of the run, the middle of the band of offsets that see it. 0 when no
 * line runs along it (a vector plan's outline is its line).
 */
function faceLine(run: Sample[], at: (t: number, off: number) => Point, u: Point, drawn: Drawn): number {
  const offsets: number[] = [], counts: number[] = [];
  for (let c = -FACE_SHIFT_MM; c <= FACE_OUT_MM; c += FACE_STEP_MM) {
    offsets.push(c);
    counts.push(run.filter((s) => drawn(at(s.t, c), u, FACE_REACH_MM)).length);
  }
  const top = Math.max(...counts);
  if (top < run.length / 2) return 0;
  // Bands of offsets that see the line as often as the best; the one nearest the outline, at its middle.
  let face = 0, nearest = Infinity;
  for (let i = 0; i < counts.length; i++) {
    if (counts[i] !== top || (i > 0 && counts[i - 1] === top)) continue;
    let j = i;
    while (j + 1 < counts.length && counts[j + 1] === top) j++;
    const middle = (offsets[i] + offsets[j]) / 2;
    if (Math.abs(middle) < nearest) { nearest = Math.abs(middle); face = middle; }
  }
  return face;
}

/**
 * The facade walls between each balcony and the indoor rooms, and each
 * balcony's door in them (as a line along the wall), for a read picture.
 */
export function balconyFacades(balconies: Point[][], indoor: Point[][], drawn: Drawn): { walls: Seg[]; doors: Door[] } {
  const walls: Seg[] = [], doors: Door[] = [];
  balconies.forEach((balcony, index) => {
    const edges = facadeEdges(balcony, indoor);
    const best: { door: Line | null; len: number } = { door: null, len: 0 };
    const placed = edges.flatMap(({ a, u, n, L, runs }) => runs.map((run) => {
      const at = (t: number, off: number) => ({ x: a.x + u.x * t + n.x * off, y: a.y + u.y * t + n.y * off });
      const face = faceLine(run, at, u, drawn);
      // The rooms' distance from that line is the facade's depth (none: the room grew up to the glass).
      return { a, u, n, L, run, at, face, body: Math.max(0, ...run.map((s) => s.gap - face)) };
    }));
    // A stretch without any body is as deep as the balcony's other stretches.
    const bodies = placed.map((p) => p.body).filter((b) => b > 0).sort((x, y) => x - y);
    const fallback = bodies.length ? bodies[bodies.length >> 1] : THIN_MM;
    for (const { u, L, run, at, face, body } of placed) {
      const thickness = Math.min(THICK_MM, Math.max(THIN_MM, body || fallback));
      // A run that reaches a corner goes all the way into it; the weld step joins it to its neighbour.
      const first = run[0].t - SAMPLE_MM / 2, last = run[run.length - 1].t + SAMPLE_MM / 2;
      const atStart = first <= SAMPLE_MM, atEnd = last >= L - SAMPLE_MM;
      const s = atStart ? 0 : first;
      const e = atEnd ? L : last;
      const mid = face + thickness / 2;
      const p = at(s, mid), q = at(e, mid);
      walls.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y, thicknessMm: thickness });
      // The glass: nothing drawn on the room's face of the wall.
      const roomFaceDrawn = (t: number) => {
        for (let off = FACE_FROM_MM; off <= thickness + FACE_PAST_MM; off += FACE_STEP_MM) if (drawn(at(t, face + off), u, FACE_REACH_MM)) return true;
        return false;
      };
      // At a corner the neighbouring facade stands in the first stretch of the run: no door there.
      const lo = atStart ? thickness : -Infinity, hi = atEnd ? L - thickness : Infinity;
      let from: number | null = null;
      const close = (end: number) => {
        if (from !== null) { from = Math.max(from, lo); end = Math.min(end, hi); }
        const w = from === null ? 0 : end - from;
        if (from !== null && w >= DOOR_MIN_MM && w <= DOOR_MAX_MM && w > best.len) {
          const d1 = at(from, mid), d2 = at(end, mid);
          best.door = { x1: d1.x, y1: d1.y, x2: d2.x, y2: d2.y };
          best.len = w;
        }
        from = null;
      };
      for (const { t } of run) {
        const glass = !roomFaceDrawn(t);
        if (glass && from === null) from = t - SAMPLE_MM / 2;
        else if (!glass) close(t - SAMPLE_MM / 2);
      }
      close(last);
    }
    if (best.door) doors.push({ ...best.door, balcony: index });
  });
  return { walls, doors };
}
