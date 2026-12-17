/**
 * "Fyll till väggen" (dom 3 dec § 4.1, the kitchen's A3): a cabinet in a row fills the row out to the wall with the
 * same kind of cabinet, its own width first and then standard widths, on both sides, until a wall, a door or another
 * unit takes over. What is left is a passbit: against a wall at least PASSBIT_MIN_MM is left, so the last door opens
 * straight out (IKEA users' own complaint: cabinets that add up to the wall's length with no room for a filler).
 *
 * Counted, never guessed: where the sink and the hob go it does not ask; those are swapped in after (Byt mot).
 * Pure: the shape and the plan in, where the new cabinets go out.
 */
import type { FloorMapShape, LineCoordinates } from '../../types';
import { worldPerMm } from '../core/units';
import { objectFootprintWorld, objectPlacement, wallEndInsetsMM, wallHalfThicknessMM, isUnifiedObjectShape } from './objectModel';
import { wallNeighbours } from './objectSnap';
import { openingHeights } from '../geometry/openingGeometry';

/** The kitchen's standard widths, mm, widest first. */
export const STANDARD_WIDTHS_MM = [800, 600, 500, 400, 300, 200, 150];
/** Against a wall at least this much is left as a passbit, mm. */
export const PASSBIT_MIN_MM = 40;
/** Units closer than this are one row, mm. */
const TOUCH_MM = 5;

type Interval = [number, number];
export interface FillSide {
  /** Toward the wall's end or its start. */
  toward: 'end' | 'start';
  /** Each new cabinet: where it starts along the wall and how wide it is, mm. */
  slots: { from: number; width: number }[];
  /** What is left between the last one and what stops the row, mm: the passbit. */
  restMM: number;
  /** What stops the row there. */
  stop: 'wall' | 'unit' | 'door';
}

/** The widths that fill `space`: the cabinet's own width as often as it fits, then the standard widths. */
export function fillWidths(space: number, own: number): number[] {
  const out: number[] = [];
  let left = space;
  const widths = [own, ...STANDARD_WIDTHS_MM.filter((w) => w < own)];
  for (const w of widths) {
    while (left >= w - 0.5) {
      out.push(w);
      left -= w;
    }
  }
  return out;
}

/**
 * What stands in the way along the wall of a thing on it, mm from the wall's start, at the thing's own height: the
 * wall's free ends (lo, hi), the units on it and round the corner, the doors and low windows, the walls across.
 */
export function wallRowObstacles(shape: FloorMapShape, shapes: FloorMapShape[]): { lo: number; hi: number; units: Interval[]; doors: Interval[]; walkThrough: { from: number; to: number; top: number }[]; walls: Interval[] } | null {
  const rel = shape.wallRelative;
  if (!rel || !isUnifiedObjectShape(shape)) return null;
  const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
  const c = wall?.coordinates as LineCoordinates | undefined;
  if (!wall || !c || typeof c.x1 !== 'number') return null;
  const ppm = worldPerMm();
  const lengthMM = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / ppm;
  const insets = wallEndInsetsMM(wall, shapes.filter((s) => s.type === 'wall'));
  const lo = insets.start;
  const hi = lengthMM - insets.end;
  const bottom = rel.elevationBottom ?? 0;
  const top = bottom + rel.height;

  // What stands in the way along the wall, mm from its start.
  const units: Interval[] = wallNeighbours(shape.id, rel, shapes).map((r) => [r.distanceFromWallStart, r.distanceFromWallStart + r.width]);
  // A door, or a window coming down into the row's height.
  const inWall = shapes.filter((s) => s.type === 'opening' && s.parentWallId === wall.id).filter((s) => openingHeights(s).sillMM < top - 1);
  const spanOf = (s: FloorMapShape): Interval => {
    const mid = (s.positionOnWall ?? 0.5) * lengthMM;
    const w = (s.metadata?.widthMM as number | undefined) ?? 900;
    return [mid - w / 2, mid + w / 2];
  };
  const doors: Interval[] = inWall.map(spanOf);
  // The ones one walks through (a door, an opening to the floor): a built-in bookcase may go on over them.
  const walkThrough = inWall
    .filter((s) => openingHeights(s).sillMM < 50)
    .map((s) => {
      const [from, to] = spanOf(s);
      const { sillMM, heightMM } = openingHeights(s);
      return { from, to, top: sillMM + heightMM };
    });
  // Units on the next wall reach into this row round the corner: their footprint in the strip before this wall.
  const ux = (c.x2 - c.x1) / (lengthMM * ppm), uy = (c.y2 - c.y1) / (lengthMM * ppm);
  const across: Interval = [Math.min(rel.perpendicularOffset, rel.perpendicularOffset + rel.depth), Math.max(rel.perpendicularOffset, rel.perpendicularOffset + rel.depth)];
  for (const s of shapes) {
    if (s.id === shape.id || s.wallRelative?.wallId === wall.id || !isUnifiedObjectShape(s) || (wall.planId && s.planId && s.planId !== wall.planId)) continue;
    const sb = s.wallRelative?.elevationBottom ?? (s.metadata?.elevationBottom as number | undefined) ?? 0;
    const sh = s.wallRelative?.height ?? (s.metadata?.elevationHeight as number | undefined) ?? 900;
    if (sb >= top - 1 || sb + sh <= bottom + 1) continue;
    const size = objectFootprintWorld(s);
    if (!size) continue;
    const { center, rotation } = objectPlacement(s);
    const r = (rotation * Math.PI) / 180;
    const ax = { x: Math.cos(r), y: Math.sin(r) }, ay = { x: -Math.sin(r), y: Math.cos(r) };
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => ({
      x: center.x + (ax.x * size.w * sx + ay.x * size.d * sy) / 2,
      y: center.y + (ax.y * size.w * sx + ay.y * size.d * sy) / 2,
    }));
    const along = corners.map((p) => ((p.x - c.x1) * ux + (p.y - c.y1) * uy) / ppm);
    const off = corners.map((p) => ((p.x - c.x1) * -uy + (p.y - c.y1) * ux) / ppm);
    if (Math.max(...off) <= across[0] + 1 || Math.min(...off) >= across[1] - 1) continue;
    units.push([Math.min(...along), Math.max(...along)]);
  }

  // A wall standing across the row stops it at its face, like the wall's own end: the stem of a T (the wall between the
  // kitchen and the bathroom against the long outer wall, provlistan 8 dec), or any wall reaching into the strip.
  const walls: Interval[] = [];
  for (const s of shapes) {
    if (s.type !== 'wall' || s.id === wall.id || (wall.planId && s.planId && s.planId !== wall.planId)) continue;
    const o = s.coordinates as LineCoordinates;
    if (typeof o?.x1 !== 'number') continue;
    const ol = Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
    if (!ol) continue;
    const half = wallHalfThicknessMM(s) * ppm;
    const nx = (-(o.y2 - o.y1) / ol) * half, ny = ((o.x2 - o.x1) / ol) * half;
    const corners = [
      { x: o.x1 + nx, y: o.y1 + ny }, { x: o.x1 - nx, y: o.y1 - ny },
      { x: o.x2 + nx, y: o.y2 + ny }, { x: o.x2 - nx, y: o.y2 - ny },
    ];
    const along = corners.map((p) => ((p.x - c.x1) * ux + (p.y - c.y1) * uy) / ppm);
    const off = corners.map((p) => ((p.x - c.x1) * -uy + (p.y - c.y1) * ux) / ppm);
    if (Math.max(...off) <= across[0] + 1 || Math.min(...off) >= across[1] - 1) continue;
    walls.push([Math.min(...along), Math.max(...along)]);
  }
  return { lo, hi, units, doors, walkThrough, walls };
}

/**
 * The free stretch of the wall around `atMM` (mm from its start) at the thing's height: from what stops it on one side
 * to what stops it on the other. Null when `atMM` itself is in a door, a unit or a wall.
 */
export function freeWallSpan(shape: FloorMapShape, shapes: FloorMapShape[], atMM: number, overDoors = false): { from: number; to: number; doors: { from: number; to: number; top: number }[] } | null {
  const o = wallRowObstacles(shape, shapes);
  if (!o) return null;
  const through = (d: Interval) => overDoors && o.walkThrough.some((w) => Math.abs(w.from - d[0]) < 1 && Math.abs(w.to - d[1]) < 1);
  // A door is in the way as an opening and, to the kitchen's row, as a unit on the wall: both go when it is gone over.
  const blocks = [...o.units.filter((d) => !through(d)), ...o.doors.filter((d) => !through(d)), ...o.walls];
  if (atMM <= o.lo || atMM >= o.hi || blocks.some(([a, b]) => a < atMM && b > atMM)) return null;
  const from = Math.max(o.lo, ...blocks.filter(([, b]) => b <= atMM).map(([, b]) => b));
  const to = Math.min(o.hi, ...blocks.filter(([a]) => a >= atMM).map(([a]) => a));
  return { from, to, doors: overDoors ? o.walkThrough.filter((w) => w.from >= from - 1 && w.to <= to + 1) : [] };
}

/** Where the row the cabinet stands in could grow, on each side; empty sides are left out. */
export function fillToWallPlan(shape: FloorMapShape, shapes: FloorMapShape[]): FillSide[] {
  const rel = shape.wallRelative;
  const o = wallRowObstacles(shape, shapes);
  if (!rel || !o) return [];
  const { lo, hi, units, doors, walls } = o;

  // The row: the cabinet and the units edge to edge with it.
  let from = rel.distanceFromWallStart;
  let to = from + rel.width;
  for (let grew = true; grew; ) {
    grew = false;
    for (const [a, b] of units) {
      if (Math.abs(a - to) <= TOUCH_MM && b > to) {
        to = b;
        grew = true;
      }
      if (Math.abs(b - from) <= TOUCH_MM && a < from) {
        from = a;
        grew = true;
      }
    }
  }

  const sides: FillSide[] = [];
  // Toward the end: the nearest thing that starts at or past the row's end.
  {
    const unit = Math.min(...units.filter(([a]) => a >= to - TOUCH_MM).map(([a]) => a), Infinity);
    const door = Math.min(...doors.filter(([, b]) => b > to).map(([a]) => a), Infinity);
    const wallAt = Math.min(hi, ...walls.filter(([a]) => a >= to - TOUCH_MM).map(([a]) => a));
    const stopAt = Math.min(unit, door, wallAt);
    const stop: FillSide['stop'] = stopAt === wallAt ? 'wall' : stopAt === door ? 'door' : 'unit';
    const space = stopAt - to - (stop === 'unit' ? 0 : PASSBIT_MIN_MM);
    const widths = fillWidths(Math.max(0, space), rel.width);
    let at = to;
    const slots = widths.map((w) => ({ from: (at += w) - w, width: w }));
    if (slots.length) sides.push({ toward: 'end', slots, restMM: Math.round(stopAt - at), stop });
  }
  {
    const unit = Math.max(...units.filter(([, b]) => b <= from + TOUCH_MM).map(([, b]) => b), -Infinity);
    const door = Math.max(...doors.filter(([a]) => a < from).map(([, b]) => b), -Infinity);
    const wallAt = Math.max(lo, ...walls.filter(([, b]) => b <= from + TOUCH_MM).map(([, b]) => b));
    const stopAt = Math.max(unit, door, wallAt);
    const stop: FillSide['stop'] = stopAt === wallAt ? 'wall' : stopAt === door ? 'door' : 'unit';
    const space = from - stopAt - (stop === 'unit' ? 0 : PASSBIT_MIN_MM);
    const widths = fillWidths(Math.max(0, space), rel.width);
    let at = from;
    const slots = widths.map((w) => ({ from: (at -= w), width: w }));
    if (slots.length) sides.push({ toward: 'start', slots, restMM: Math.round(at - stopAt), stop });
  }
  return sides;
}
