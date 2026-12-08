/**
 * Hörnets grepp (domen 8 dec § 5): a board one saws oneself (Skiva, Hylla, a board in an own furniture) rounds its
 * corner where it stands, as a wall's corner does: a small grip just inside each corner of the selected board, drag
 * it in to round, a click opens the radius as a number in Objektdetaljer. Stavar, cabinets and appliances are not
 * rounded: they are not made on site.
 *
 * Pure geometry plus one command per drag step; the gesture around it is SelectTool's.
 */

import type { FloorMapShape } from '../../types';
import { execute } from '../core/commands';
import { mmToWorld, worldToMm } from '../core/units';
import { isBoardId } from '../../objectLibrary/boards';
import { isUnifiedObjectShape, objectCornerRadiiMM, objectFootprintMM, objectPlacement, rectCornersMM } from './objectModel';

type Pt = { x: number; y: number };

/** Radii snap to this, mm; below it the corner is square again. */
const STEP_MM = 5;

/** How far past the arc the grip sits, screen px. */
export const OBJECT_CORNER_GAP_PX = 7;

export const roundsCorners = (shape: FloorMapShape) => isUnifiedObjectShape(shape) && isBoardId(shape.metadata?.unifiedObjectId as string | undefined);

export interface ObjectCornerGrip {
  index: number;
  /** The corner and where the grip sits (world), the inward bisector (unit), the radius now (mm). */
  corner: Pt;
  at: Pt;
  bisector: Pt;
  radiusMM: number;
}

interface LocalCorner {
  p: Pt;
  ua: Pt;
  ub: Pt;
  angle: number;
  la: number;
  lb: number;
}

function localCorners(shape: FloorMapShape): LocalCorner[] {
  const pts = objectFootprintMM(shape) ?? rectCornersMM(shape);
  if (!pts) return [];
  const n = pts.length;
  return pts.map((p, i) => {
    const prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n];
    const a = { x: prev.x - p.x, y: prev.y - p.y }, b = { x: next.x - p.x, y: next.y - p.y };
    const la = Math.hypot(a.x, a.y) || 1, lb = Math.hypot(b.x, b.y) || 1;
    const ua = { x: a.x / la, y: a.y / la }, ub = { x: b.x / lb, y: b.y / lb };
    const angle = Math.acos(Math.max(-1, Math.min(1, ua.x * ub.x + ua.y * ub.y)));
    return { p, ua, ub, angle, la, lb };
  });
}

/** How far the arc's middle lies from the corner along the bisector, per mm of radius. */
const arcMidPerMM = (angle: number) => 1 / Math.sin(angle / 2) - 1;

/**
 * The largest radius a drag gives: half the shorter edge, so two corners dragged all the way make a round end (a
 * bench, a shelf's front). The panel's number may go further, as roundPolygon allows.
 */
function maxRadiusMM(c: LocalCorner): number {
  return (Math.min(c.la, c.lb) / 2) * Math.tan(c.angle / 2);
}

function toWorld(shape: FloorMapShape) {
  const { center, rotation } = objectPlacement(shape);
  const r = (rotation * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
  return {
    point: (p: Pt): Pt => ({ x: center.x + mmToWorld(p.x * cos - p.y * sin), y: center.y + mmToWorld(p.x * sin + p.y * cos) }),
    dir: (v: Pt): Pt => ({ x: v.x * cos - v.y * sin, y: v.x * sin + v.y * cos }),
  };
}

/** The grips of one board, `gapWorld` past the arc so a square corner's grip is not on the corner itself. */
export function objectCornerGrips(shape: FloorMapShape, gapWorld: number): ObjectCornerGrip[] {
  if (!roundsCorners(shape)) return [];
  const corners = localCorners(shape);
  const radii = objectCornerRadiiMM(shape) ?? corners.map(() => 0);
  const w = toWorld(shape);
  return corners.flatMap((c, i) => {
    if (c.angle < 1e-3 || Math.PI - c.angle < 1e-3) return [];
    const bis = { x: c.ua.x + c.ub.x, y: c.ua.y + c.ub.y };
    const bl = Math.hypot(bis.x, bis.y) || 1;
    const bisector = w.dir({ x: bis.x / bl, y: bis.y / bl });
    const corner = w.point(c.p);
    const d = mmToWorld((radii[i] ?? 0) * arcMidPerMM(c.angle)) + gapWorld;
    return [{ index: i, corner, at: { x: corner.x + bisector.x * d, y: corner.y + bisector.y * d }, bisector, radiusMM: radii[i] ?? 0 }];
  });
}

/** The radius a drag to `world` gives the corner: how far in along the bisector, in steps of 5 mm, within reach. */
export function cornerRadiusAt(shape: FloorMapShape, index: number, world: Pt, gapWorld: number): number | null {
  const corners = localCorners(shape);
  const c = corners[index];
  const grip = objectCornerGrips(shape, gapWorld).find((g) => g.index === index);
  if (!c || !grip) return null;
  const along = (world.x - grip.corner.x) * grip.bisector.x + (world.y - grip.corner.y) * grip.bisector.y - gapWorld;
  const raw = worldToMm(Math.max(0, along)) / arcMidPerMM(c.angle);
  const r = Math.min(raw, maxRadiusMM(c));
  const stepped = Math.round(r / STEP_MM) * STEP_MM;
  return stepped < STEP_MM ? 0 : stepped;
}

/** One drag step: the corner's radius set, the others as they were. Inside the caller's gesture (one undo step). */
export function dragObjectCorner(id: string, index: number, world: Pt, gapWorld: number, shapes: FloorMapShape[]): number | null {
  const shape = shapes.find((s) => s.id === id);
  if (!shape) return null;
  const r = cornerRadiusAt(shape, index, world, gapWorld);
  if (r === null) return null;
  const n = localCorners(shape).length;
  const radii = objectCornerRadiiMM(shape) ?? Array.from({ length: n }, () => 0);
  if ((radii[index] ?? 0) === r) return r;
  const next = radii.map((v, i) => (i === index ? r : v));
  execute('shape.update', {
    id,
    updates: { metadata: { ...shape.metadata, cornerRadiiMM: next.some((v) => v > 0) ? next : undefined } },
  });
  return r;
}
