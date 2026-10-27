/**
 * SnapEngine — the single snapping entry point for all v2 editor tools.
 *
 * Providers in priority order: endpoint/junction → midpoint → perpendicular
 * (from the anchor onto a wall) → wall body → extension (along a wall's own
 * direction past its end) → alignment guides → ortho/45° constraint → grid. Thresholds are zoom-aware (defined in
 * screen px, converted to world units per call). The result carries visual
 * feedback (glyphs + guides) so the overlay renders exactly what snapped.
 */

import { FloorMapShape, LineCoordinates } from '../../types';
import { useFloorMapStore } from '../../store';
import { formatWorldAsMm, mmToWorld } from '../core/units';
import { Point, SnapGlyph, SnapGuideLine } from '../state/uiStore';
import i18n from '@/i18n/config';

export interface SnapInput {
  /** Raw pointer position in world coords. */
  point: Point;
  /** Anchor for ortho/45 constraint (e.g. previous polyline vertex). */
  anchor?: Point;
  /**
   * Far ends of the walls meeting at a dragged corner. Each one that the
   * pointer is nearly square (or 45°) to holds its wall straight; two of
   * them pin the corner where both walls are straight.
   */
  anchors?: Point[];
  /** Hold-key override: disable all snapping (Cmd/Ctrl held). */
  disabled?: boolean;
  /** Force ortho to anchor (Shift held). */
  forceOrtho?: boolean;
  /** Shape ids to ignore (e.g. the shape being dragged). */
  ignoreIds?: string[];
  /**
   * Also snap onto a wall's centre line (a wall drawn against the side of
   * another one meets it as a T). Only the wall tool asks: the wall graph
   * sees a T where an end sits on another wall's centre line.
   */
  wallBody?: boolean;
}

export interface SnapResult {
  point: Point;
  glyphs: SnapGlyph[];
  guides: SnapGuideLine[];
}

// Thresholds in screen px
const ENDPOINT_PX = 12;
const MIDPOINT_PX = 10;
const ALIGN_PX = 8;
const WALL_BODY_PX = 8;
const PERP_PX = 10;
const EXTENSION_PX = 8;
const ORTHO_SNAP_DEG = 7; // auto-snap to 0/45/90 within this many degrees

const wallLines = (shapes: FloorMapShape[], planId: string | null, ignore: Set<string>) =>
  shapes.filter(
    (s): s is FloorMapShape & { coordinates: LineCoordinates } =>
      (s.type === 'wall' || s.type === 'line') &&
      !!s.coordinates &&
      'x1' in (s.coordinates as object) &&
      (!planId || s.planId === planId) &&
      !s.hidden &&
      !ignore.has(s.id)
  );

/** The 0/45/90° direction from `from` to `to`, when the pointer is that close to it (always, when forced). */
function squareAngle(from: Point, to: Point, force = false): number | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.hypot(dx, dy) === 0) return null;
  const angle = Math.atan2(dy, dx);
  const step = Math.PI / 4;
  const snapped = Math.round(angle / step) * step;
  return force || Math.abs(angle - snapped) * (180 / Math.PI) < ORTHO_SNAP_DEG ? snapped : null;
}

function intersectRays(r1: { a: Point; angle: number }, r2: { a: Point; angle: number }): Point | null {
  const d1 = { x: Math.cos(r1.angle), y: Math.sin(r1.angle) };
  const d2 = { x: Math.cos(r2.angle), y: Math.sin(r2.angle) };
  const det = d1.x * d2.y - d1.y * d2.x;
  if (Math.abs(det) < 1e-6) return null;
  const t = ((r2.a.x - r1.a.x) * d2.y - (r2.a.y - r1.a.y) * d2.x) / det;
  return { x: r1.a.x + d1.x * t, y: r1.a.y + d1.y * t };
}

type WallLine = FloorMapShape & { coordinates: LineCoordinates };

function wallBodySnap(
  at: Point,
  lines: WallLine[],
  reach: number,
  lock: { anchor: Point; angle: number } | null
): { p: Point; angle: number } | null {
  let best: { p: Point; d: number; angle: number } | null = null;
  for (const line of lines) {
    if (line.type !== 'wall') continue;
    const c = line.coordinates;
    const dx = c.x2 - c.x1, dy = c.y2 - c.y1;
    const L = Math.hypot(dx, dy);
    if (L === 0) continue;
    const ux = dx / L, uy = dy / L;
    const half = mmToWorld((line.thicknessMM ?? 100) / 2);
    let p: Point;
    if (lock) {
      // Where the locked ray crosses this centre line.
      const rx = Math.cos(lock.angle), ry = Math.sin(lock.angle);
      const det = rx * uy - ry * ux;
      if (Math.abs(det) < 1e-6) continue;
      const s = ((c.x1 - lock.anchor.x) * uy - (c.y1 - lock.anchor.y) * ux) / det;
      if (s <= 0) continue;
      p = { x: lock.anchor.x + rx * s, y: lock.anchor.y + ry * s };
    } else {
      const t = (at.x - c.x1) * ux + (at.y - c.y1) * uy;
      p = { x: c.x1 + ux * t, y: c.y1 + uy * t };
    }
    const t = (p.x - c.x1) * ux + (p.y - c.y1) * uy;
    if (t <= 0 || t >= L) continue;
    const d = Math.hypot(at.x - p.x, at.y - p.y);
    if (d <= reach + half && (!best || d < best.d)) best = { p, d, angle: Math.atan2(dy, dx) };
  }
  return best ? { p: best.p, angle: best.angle } : null;
}

/**
 * Perpendicular: the foot of the square from the anchor onto a wall, when the
 * pointer is near it. The new wall then meets the old one at exactly 90°.
 */
export function perpendicularSnap(at: Point, anchor: Point, lines: WallLine[], reach: number): { p: Point; angle: number } | null {
  let best: { p: Point; d: number; angle: number } | null = null;
  for (const line of lines) {
    const c = line.coordinates;
    const dx = c.x2 - c.x1, dy = c.y2 - c.y1;
    const L = Math.hypot(dx, dy);
    if (L === 0) continue;
    const ux = dx / L, uy = dy / L;
    const t = (anchor.x - c.x1) * ux + (anchor.y - c.y1) * uy;
    if (t <= 0 || t >= L) continue;
    const foot = { x: c.x1 + ux * t, y: c.y1 + uy * t };
    // The anchor on the line itself has no square to draw.
    if (Math.hypot(anchor.x - foot.x, anchor.y - foot.y) < reach) continue;
    const d = Math.hypot(at.x - foot.x, at.y - foot.y);
    if (d < reach && (!best || d < best.d)) best = { p: foot, d, angle: Math.atan2(dy, dx) };
  }
  return best ? { p: best.p, angle: best.angle } : null;
}

/**
 * Extension: along a wall's own direction past one of its ends, when the
 * pointer is near that line. Returns the point on the line and the end the
 * thin guide runs from. With an angle lock the point is where the locked ray
 * crosses the extension.
 */
export function extensionSnap(
  at: Point,
  lines: WallLine[],
  reach: number,
  lock: { anchor: Point; angle: number } | null
): { p: Point; from: Point } | null {
  let best: { p: Point; from: Point; d: number } | null = null;
  for (const line of lines) {
    const c = line.coordinates;
    const dx = c.x2 - c.x1, dy = c.y2 - c.y1;
    const L = Math.hypot(dx, dy);
    if (L === 0) continue;
    const ux = dx / L, uy = dy / L;
    let p: Point;
    if (lock) {
      const rx = Math.cos(lock.angle), ry = Math.sin(lock.angle);
      const det = rx * uy - ry * ux;
      if (Math.abs(det) < 1e-6) continue;
      const s = ((c.x1 - lock.anchor.x) * uy - (c.y1 - lock.anchor.y) * ux) / det;
      if (s <= 0) continue;
      p = { x: lock.anchor.x + rx * s, y: lock.anchor.y + ry * s };
    } else {
      const t = (at.x - c.x1) * ux + (at.y - c.y1) * uy;
      p = { x: c.x1 + ux * t, y: c.y1 + uy * t };
    }
    const t = (p.x - c.x1) * ux + (p.y - c.y1) * uy;
    // Only past an end: on the wall itself the body and endpoint snaps answer.
    if (t >= 0 && t <= L) continue;
    const from = t < 0 ? { x: c.x1, y: c.y1 } : { x: c.x2, y: c.y2 };
    const d = Math.hypot(at.x - p.x, at.y - p.y);
    if (d < reach && (!best || d < best.d)) best = { p, from, d };
  }
  return best ? { p: best.p, from: best.from } : null;
}

/**
 * The lock in sight (Cowork F603, Carl 27 okt): when what is dragged holds a wall straight (0/90°) or at
 * 45° from its fixed point, a guide runs from that point through it, labelled "rak" or "45°". Shift
 * holds it, a drag near square finds it; either way the person sees which wall is being straightened.
 */
export function snap(input: SnapInput): SnapResult {
  const result = snapCore(input);
  if (!input.anchor || result.guides.some((g) => g.kind === 'lock')) return result;
  const lock = lockGuide(input.anchor, result.point);
  return lock ? { ...result, guides: [...result.guides, lock] } : result;
}

/** A guide from `from` through `to` when the line between runs at a multiple of 45°. */
function lockGuide(from: Point, to: Point): SnapGuideLine | null {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (Math.hypot(dx, dy) < 1e-6) return null;
  const angle = Math.atan2(dy, dx);
  const step = Math.PI / 4;
  const k = Math.round(angle / step);
  if (Math.abs(angle - k * step) > 1e-6) return null;
  return { from, to, kind: 'lock', distanceLabel: k % 2 === 0 ? i18n.t('floormap.snap.straight', 'rak') : '45°' };
}

function snapCore(input: SnapInput): SnapResult {
  const state = useFloorMapStore.getState();
  const { zoom } = state.viewState;
  const planId = state.currentPlanId;
  const snapEnabled = state.projectSettings.snapEnabled && !input.disabled;
  const ignore = new Set(input.ignoreIds ?? []);

  let point: Point = { ...input.point };
  const glyphs: SnapGlyph[] = [];
  const guides: SnapGuideLine[] = [];

  // 0. A dragged corner keeps its walls straight. Without this a corner
  //    dropped on the grid left an imported wall (ends off the grid) a hair
  //    crooked, and nothing could pull it straight again.
  //    Shift holds them straight however far off the pointer is.
  if (input.anchors?.length && (snapEnabled || input.forceOrtho) && !input.anchor) {
    const rays = input.anchors
      .map((a) => ({ a, angle: squareAngle(a, point, input.forceOrtho) }))
      .filter((r): r is { a: Point; angle: number } => r.angle !== null);
    const corner = rays.length >= 2 ? intersectRays(rays[0], rays[1]) : null;
    if (corner) {
      return {
        point: corner,
        glyphs: [{ kind: 'alignment', at: corner }],
        guides: [rays[0], rays[1]].map((r) => lockGuide(r.a, corner) ?? { from: r.a, to: corner }),
      };
    }
    if (rays.length >= 1) {
      return snap({ ...input, anchors: undefined, anchor: rays[0].a });
    }
  }

  // 1. Angle constraint relative to anchor (applied first; positional snaps
  //    then project onto the constrained ray).
  let constrainedAngle: number | null = null;
  if (input.anchor) {
    const dx = point.x - input.anchor.x;
    const dy = point.y - input.anchor.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0) {
      const angle = Math.atan2(dy, dx);
      const step = Math.PI / 4; // 45°
      const snapped = Math.round(angle / step) * step;
      const deviation = Math.abs(angle - snapped) * (180 / Math.PI);
      if (input.forceOrtho || (snapEnabled && deviation < ORTHO_SNAP_DEG)) {
        constrainedAngle = snapped;
        point = {
          x: input.anchor.x + Math.cos(snapped) * dist,
          y: input.anchor.y + Math.sin(snapped) * dist,
        };
      }
    }
  }

  if (!snapEnabled) {
    return { point, glyphs, guides };
  }

  const lines = wallLines(state.shapes, planId, ignore);
  const endpointThreshold = ENDPOINT_PX / zoom;
  const midpointThreshold = MIDPOINT_PX / zoom;
  const alignThreshold = ALIGN_PX / zoom;

  const projectOntoConstraint = (p: Point): Point => {
    if (constrainedAngle === null || !input.anchor) return p;
    const ux = Math.cos(constrainedAngle);
    const uy = Math.sin(constrainedAngle);
    const t = (p.x - input.anchor.x) * ux + (p.y - input.anchor.y) * uy;
    return { x: input.anchor.x + ux * t, y: input.anchor.y + uy * t };
  };

  // 2. Endpoint snap (strongest positional snap; wins outright and may break
  //    the angle constraint — closing a loop beats staying orthogonal).
  let best: { p: Point; d: number; kind: SnapGlyph['kind'] } | null = null;
  for (const line of lines) {
    const c = line.coordinates;
    for (const p of [
      { x: c.x1, y: c.y1 },
      { x: c.x2, y: c.y2 },
    ]) {
      const d = Math.hypot(p.x - point.x, p.y - point.y);
      if (d < endpointThreshold && (!best || d < best.d)) {
        best = { p, d, kind: 'endpoint' };
      }
    }
  }

  // 3. Midpoint snap
  if (!best) {
    for (const line of lines) {
      const c = line.coordinates;
      const mid = { x: (c.x1 + c.x2) / 2, y: (c.y1 + c.y2) / 2 };
      const d = Math.hypot(mid.x - point.x, mid.y - point.y);
      if (d < midpointThreshold && (!best || d < best.d)) {
        best = { p: mid, d, kind: 'midpoint' };
      }
    }
  }

  if (best) {
    glyphs.push({ kind: best.kind, at: best.p });
    return { point: best.p, glyphs, guides };
  }

  // 3a. Perpendicular from the anchor (a wall being drawn) onto another wall.
  if (input.anchor) {
    const perp = perpendicularSnap(point, input.anchor, lines, PERP_PX / zoom);
    if (perp) {
      glyphs.push({ kind: 'perpendicular', at: perp.p, angle: perp.angle });
      return { point: perp.p, glyphs, guides };
    }
  }

  // 3b. Wall body: onto the nearest wall's centre line, within its half
  //     thickness + a few px. With an angle lock the point is where the
  //     locked ray crosses that centre line, so the new wall stays square.
  if (input.wallBody) {
    const body = wallBodySnap(point, lines, WALL_BODY_PX / zoom, constrainedAngle !== null ? { anchor: input.anchor!, angle: constrainedAngle } : null);
    if (body) {
      // The ⊥'s stem points the way the new wall comes from.
      const from = input.anchor ?? input.point;
      const flip = Math.sin(body.angle) * (from.x - body.p.x) - Math.cos(body.angle) * (from.y - body.p.y) < 0;
      glyphs.push({ kind: 'tee', at: body.p, angle: body.angle + (flip ? Math.PI : 0) });
      return { point: body.p, glyphs, guides };
    }
  }

  // 3c. Extension: along a wall's own direction past its end, a thin guide back to that end.
  const lock = constrainedAngle !== null && input.anchor ? { anchor: input.anchor, angle: constrainedAngle } : null;
  const ext = extensionSnap(point, lines, EXTENSION_PX / zoom, lock);
  if (ext) {
    glyphs.push({ kind: 'extension', at: ext.p });
    guides.push({ from: ext.from, to: ext.p, distanceLabel: formatWorldAsMm(Math.hypot(ext.p.x - ext.from.x, ext.p.y - ext.from.y)) });
    return { point: ext.p, glyphs, guides };
  }

  // 4. Alignment guides: align x/y with existing endpoints (extension lines).
  let alignedX: { value: number; ref: Point } | null = null;
  let alignedY: { value: number; ref: Point } | null = null;
  for (const line of lines) {
    const c = line.coordinates;
    for (const p of [
      { x: c.x1, y: c.y1 },
      { x: c.x2, y: c.y2 },
    ]) {
      const dxAbs = Math.abs(p.x - point.x);
      const dyAbs = Math.abs(p.y - point.y);
      if (dxAbs < alignThreshold && (!alignedX || dxAbs < Math.abs(alignedX.value - point.x))) {
        alignedX = { value: p.x, ref: p };
      }
      if (dyAbs < alignThreshold && (!alignedY || dyAbs < Math.abs(alignedY.value - point.y))) {
        alignedY = { value: p.y, ref: p };
      }
    }
  }

  if (constrainedAngle === null) {
    if (alignedX) {
      point = { ...point, x: alignedX.value };
      guides.push({
        from: alignedX.ref,
        to: point,
        distanceLabel: formatWorldAsMm(Math.hypot(point.x - alignedX.ref.x, point.y - alignedX.ref.y)),
      });
      glyphs.push({ kind: 'alignment', at: { ...point } });
    }
    if (alignedY) {
      point = { ...point, y: alignedY.value };
      guides.push({
        from: alignedY.ref,
        to: point,
        distanceLabel: formatWorldAsMm(Math.hypot(point.x - alignedY.ref.x, point.y - alignedY.ref.y)),
      });
      glyphs.push({ kind: 'alignment', at: { ...point } });
    }
  }

  // 5. Grid snap (weakest). Project back onto the angle constraint if active.
  const gridWorld = state.projectSettings.gridInterval * (state.scaleSettings.pixelsPerMm || 0.1);
  if (gridWorld > 0 && !alignedX && !alignedY) {
    const snappedToGrid = {
      x: Math.round(point.x / gridWorld) * gridWorld,
      y: Math.round(point.y / gridWorld) * gridWorld,
    };
    point = projectOntoConstraint(snappedToGrid);
  }

  return { point, glyphs, guides };
}
