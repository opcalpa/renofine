/**
 * Carl's rule for raster plans: a room ends at the wall's line, not at its door.
 *
 * Every door-sized gap in a wall is an opening — a boundary between the rooms
 * on either side AND a way in — whether or not a swing is drawn. Estate-agent
 * plans leave most openings swingless, and a raster's swings are often too
 * faint or too rounded to measure. Two kinds of gap:
 *   - between two collinear wall strips (a door in a straight wall);
 *   - between a wall's end and the face of the wall it points at (a door next
 *     to a corner, a stub wall with a passage beside it).
 *
 * For each, this pre-step draws a dashed threshold along both wall faces, on
 * the layer GAP_LAYER, and the engine reads jamb-to-jamb dashes on that layer
 * as doorways (DetectOptions.doorwayLayer). Where a threshold ends on the body
 * of a wall face, that face is split in two at that point — same ink, but the
 * engine gets the jamb it looks for. Gaps the drawing already dashes across
 * (a threshold, a wall being torn down) are left to the engine.
 *
 * Works in image pixels; the scale only sets what counts as door-sized.
 */

import type { Segment } from '../vectorPlan/segments.ts';
import { findWallStrips, toLine, type DetectOptions, type Line } from '../vectorPlan/rooms.ts';

export const GAP_LAYER = 'raster-gap';

export interface GapOptions {
  /** Gaps up to this wide (mm) are openings. */
  maxGapMm?: number;
  /** Narrower than this (mm) is round-off between two pieces of one wall. */
  minGapMm?: number;
  /**
   * Also close gaps between a wall's end and the face it points at. Catches
   * doors beside a corner and stub walls, but a cabinet or fixture outline
   * that pairs up like a wall also shoots a "threshold" across the room.
   */
  endGaps?: boolean;
}

const COS_1DEG = Math.cos(Math.PI / 180);
const SIN_2DEG = Math.sin((2 * Math.PI) / 180);

interface Indexed extends Line {
  seg: number;
}

/**
 * Returns the segments to hand the engine: the input (with wall faces split at
 * new jambs) plus the threshold dashes.
 */
export function closeWallGaps(
  segments: Segment[],
  mmPerPx: number,
  options: GapOptions = {},
  detect: DetectOptions = {},
): { segments: Segment[]; dashes: number; gaps: number } {
  const maxGap = options.maxGapMm ?? 1300;
  const minGap = options.minGapMm ?? 60;
  const o: Required<DetectOptions> = {
    cellMm: 20, minWallMm: 60, maxWallMm: 400, minFaceMm: 250, maxDoorMm: 1300, minRoomMm2: 800_000,
    maxSwingRatio: 1.12, minOpeningMm: 400, touchMm: 20, doorwayLayer: null, debug: false,
    ...detect,
  };
  const tol = Math.max(mmPerPx * 1.5, 5);
  const lines: Indexed[] = [];
  segments.forEach((s, i) => {
    const l = toLine(s, mmPerPx);
    if (l) lines.push({ ...l, seg: i });
  });
  const found = findWallStrips(lines, o) as unknown as { line: Indexed; partner: Indexed }[];
  const faces = [...new Set(found.flatMap((f) => [f.line, f.partner]))];
  const short = lines.filter((c) => c.len < o.minFaceMm);
  const along = (a: Line, c: { ax: number; ay: number }) => (c.ax - a.ax) * a.ux + (c.ay - a.ay) * a.uy;
  const off = (a: Line, c: { ax: number; ay: number }) => Math.abs((c.ax - a.ax) * -a.uy + (c.ay - a.ay) * a.ux);
  // Already dashed across by the drawing itself?
  const dashedAcross = (a: Line, t0: number, t1: number) =>
    short
      .filter((c) => Math.abs(a.ux * c.ux + a.uy * c.uy) >= COS_1DEG && off(a, c) <= tol)
      .filter((c) => along(a, c) > t0 - 1 && along(a, c) < t1 + 1)
      .reduce((sum, c) => sum + c.len, 0) > 0.4 * (t1 - t0);

  const out: Segment[] = [];
  const splits = new Map<number, number[]>(); // segment index → split positions (mm along its Line)
  const seen = new Set<string>();
  let gaps = 0;
  const dash = (a: Line, t0: number, t1: number) => {
    const key = [a.ax + a.ux * t0, a.ay + a.uy * t0, a.ax + a.ux * t1, a.ay + a.uy * t1].map((v) => Math.round(v / 10)).join(',');
    if (seen.has(key)) return;
    seen.add(key);
    gaps++;
    const gap = t1 - t0;
    const n = Math.max(3, Math.ceil(gap / 160));
    const pitch = gap / n;
    const len = pitch - Math.min(40, pitch / 3);
    for (let k = 0; k < n; k++) {
      const s0 = t0 + k * pitch, s1 = k === n - 1 ? t1 : s0 + len;
      out.push({
        x1: (a.ax + a.ux * s0) / mmPerPx, y1: (a.ay + a.uy * s0) / mmPerPx,
        x2: (a.ax + a.ux * s1) / mmPerPx, y2: (a.ay + a.uy * s1) / mmPerPx,
        layer: GAP_LAYER,
      });
    }
  };

  for (const a of faces) {
    // Look forward from a's end (b end), and backward from its start.
    for (const dir of [1, -1]) {
      const end = dir === 1 ? { x: a.bx, y: a.by } : { x: a.ax, y: a.ay };
      const ux = a.ux * dir, uy = a.uy * dir;
      // Distance along the ray to the first face that blocks it.
      let best = Infinity;
      let hit: { face: Indexed; t: number; perpendicular: boolean; at: number } | null = null;
      for (const c of faces) {
        if (c === a) continue;
        const dot = a.ux * c.ux + a.uy * c.uy;
        if (Math.abs(dot) >= COS_1DEG) {
          // Collinear face further along.
          if (off(a, c) > tol) continue;
          const d = dir === 1 ? Math.min(along(a, c), along(a, { ax: c.bx, ay: c.by })) - a.len : -Math.max(along(a, c), along(a, { ax: c.bx, ay: c.by }));
          if (d > -1 && d < best) { best = d; hit = { face: c, t: d, perpendicular: false, at: 0 }; }
        } else if (Math.abs(dot) <= SIN_2DEG) {
          // Perpendicular face across the ray: where does the ray cross its line?
          const nx = -c.uy, ny = c.ux;
          const denom = ux * nx + uy * ny;
          if (Math.abs(denom) < 1e-9) continue;
          const d = ((c.ax - end.x) * nx + (c.ay - end.y) * ny) / denom;
          if (d < -1 || d >= best) continue;
          const px = end.x + ux * d, py = end.y + uy * d;
          const s = (px - c.ax) * c.ux + (py - c.ay) * c.uy;
          if (s < -tol || s > c.len + tol) continue;
          best = d;
          hit = { face: c, t: d, perpendicular: true, at: s };
        }
      }
      if (!hit || best < minGap || best > maxGap) continue;
      if (hit.perpendicular && options.endGaps === false) continue;
      const t0 = dir === 1 ? a.len : -best, t1 = dir === 1 ? a.len + best : 0;
      if (dashedAcross(a, t0, t1)) continue;
      dash(a, t0, t1);
      if (hit.perpendicular && hit.at > tol && hit.at < hit.face.len - tol) {
        splits.set(hit.face.seg, [...(splits.get(hit.face.seg) ?? []), hit.at]);
      }
    }
  }

  const result: Segment[] = [];
  segments.forEach((s, i) => {
    const at = splits.get(i);
    if (!at) {
      result.push(s);
      return;
    }
    const l = toLine(s, mmPerPx) as Line;
    const cuts = [0, ...[...new Set(at.map((v) => Math.round(v)))].sort((p, q) => p - q), l.len];
    for (let k = 0; k + 1 < cuts.length; k++) {
      if (cuts[k + 1] - cuts[k] < 1) continue;
      result.push({
        ...s,
        x1: (l.ax + l.ux * cuts[k]) / mmPerPx, y1: (l.ay + l.uy * cuts[k]) / mmPerPx,
        x2: (l.ax + l.ux * cuts[k + 1]) / mmPerPx, y2: (l.ay + l.uy * cuts[k + 1]) / mmPerPx,
      });
    }
  });
  return { segments: [...result, ...out], dashes: out.length, gaps };
}
