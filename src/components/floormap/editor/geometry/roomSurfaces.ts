/**
 * The room's own surfaces beyond floor and walls: the skirting board round
 * the floor and the ceiling. Both are ROOM properties (95 % of rooms have the
 * same skirting all round; the exception is per wall face, `noSkirting` on
 * `wall.sides`), stored on the room shape's metadata and drawn by the plan's
 * panels, the wall view and 3D from the same record.
 *
 * Pure: no store, no React.
 */

import { samePaint } from '@/lib/paintColour';
import type { FloorMapShape } from '../../types';
import type { PaintSpec } from '@/lib/paintColour';

export type SkirtingKind = 'smooth' | 'profiled' | 'tile';

export interface RoomSkirting {
  on: boolean;
  heightMM: number;
  kind: SkirtingKind;
  /** Drawing hex; null = the standard white. */
  color?: string | null;
  /** Code, make and product of the paint/finish. */
  paint?: PaintSpec | null;
  /** Where to buy the board itself. */
  link?: string | null;
}

export const SKIRTING_HEIGHTS_MM = [56, 70, 95, 120] as const;
export const SKIRTING_KINDS: { value: SkirtingKind; labelKey: string; fallback: string }[] = [
  { value: 'smooth', labelKey: 'skirtingDetails.kind.smooth', fallback: 'slät' },
  { value: 'profiled', labelKey: 'skirtingDetails.kind.profiled', fallback: 'profilerad' },
  { value: 'tile', labelKey: 'skirtingDetails.kind.tile', fallback: 'kakelsockel' },
];
/** What a skirting without a colour of its own is drawn in: the white of the paint chips. */
export const SKIRTING_WHITE = '#f4f3ef';
/** A board's thickness off the wall (mm), for 3D. */
export const SKIRTING_THICKNESS_MM = 12;

export const DEFAULT_SKIRTING: RoomSkirting = { on: true, heightMM: 70, kind: 'smooth', color: null, paint: null, link: null };

/** What a room has chosen: its stored skirting (on or off), or null when nothing was chosen. */
export function chosenSkirting(room: FloorMapShape): RoomSkirting | null {
  const s = room.metadata?.skirting as RoomSkirting | undefined;
  return s ? { ...DEFAULT_SKIRTING, ...s, on: !!s.on } : null;
}

/** Two choices alike in what you buy and see (the shop link is not part of it). */
export function sameSkirting(a: RoomSkirting | null, b: RoomSkirting | null): boolean {
  if (!a || !b) return a === b;
  if (!a.on || !b.on) return a.on === b.on;
  return a.heightMM === b.heightMM && a.kind === b.kind && (a.color ?? null) === (b.color ?? null) && samePaint(a.paint, b.paint);
}

/** The room's skirting when it has one switched on, else null. */
export function skirtingOf(room: FloorMapShape | null | undefined): RoomSkirting | null {
  const s = room?.metadata?.skirting as RoomSkirting | undefined;
  return s?.on ? { ...DEFAULT_SKIRTING, ...s } : null;
}

/** The skirting the user switched off on purpose (as opposed to never chosen). */
export function skirtingSwitchedOff(room: FloorMapShape | null | undefined): boolean {
  const s = room?.metadata?.skirting as RoomSkirting | undefined;
  return !!s && !s.on;
}

export const skirtingColor = (s: RoomSkirting) => s.color ?? SKIRTING_WHITE;

/** Intervals [from, to] left of `[from, to]` once `cuts` are taken out; cuts may overlap and stick out. */
export function subtractIntervals(from: number, to: number, cuts: ReadonlyArray<readonly [number, number]>): Array<[number, number]> {
  const sorted = cuts
    .map(([a, b]) => [Math.min(a, b), Math.max(a, b)] as const)
    .filter(([a, b]) => b > from && a < to)
    .sort((x, y) => x[0] - y[0]);
  const out: Array<[number, number]> = [];
  let at = from;
  for (const [a, b] of sorted) {
    if (a > at) out.push([at, Math.min(a, to)]);
    at = Math.max(at, b);
    if (at >= to) break;
  }
  if (at < to) out.push([at, to]);
  // Slivers under 5 mm are rounding, not skirting.
  return out.filter(([a, b]) => b - a >= 5);
}

export const intervalsLength = (runs: ReadonlyArray<readonly [number, number]>) => runs.reduce((n, [a, b]) => n + (b - a), 0);

// ── Ceiling ─────────────────────────────────────────────────────────────

/** The DB values of `ceiling_spec.material` the room details already know (gips, puts, tra_panel). */
export type CeilingFinish = 'gips' | 'puts' | 'tra_panel';

export interface RoomCeiling {
  color?: string | null;
  paint?: PaintSpec | null;
  finish?: CeilingFinish | null;
  /** Taklinjen (dom 8 dec § 4): how far the ceiling's colour goes down the walls, mm; none when unset. */
  lineMM?: number | null;
}

/** Taklinjen's choices, mm: a painter's line of 15 mm, or the 10–15 cm an older flat's ceiling colour comes down
 * (Gotlandsgatan's bedroom and living room, Carl 14 dec; the 8 dec choice of 10–20 mm was an assumption). */
export const CEILING_LINES_MM = [15, 100, 150] as const;
export const ceilingLineMM = (room: FloorMapShape | null | undefined) => {
  const v = (room?.metadata?.ceiling as RoomCeiling | undefined)?.lineMM;
  return typeof v === 'number' && v > 0 ? v : 0;
};

export const CEILING_FINISHES: { value: CeilingFinish; labelKey: string; fallback: string }[] = [
  { value: 'gips', labelKey: 'ceilingDetails.finish.smooth', fallback: 'Slät' },
  { value: 'puts', labelKey: 'ceilingDetails.finish.plaster', fallback: 'Puts' },
  { value: 'tra_panel', labelKey: 'ceilingDetails.finish.panel', fallback: 'Panel' },
];
/** A ceiling nobody chose a colour for: white, a shade warm. */
export const CEILING_WHITE = '#f6f4ef';

export function ceilingOf(room: FloorMapShape | null | undefined): RoomCeiling {
  return (room?.metadata?.ceiling as RoomCeiling | undefined) ?? {};
}

export const ceilingColor = (room: FloorMapShape | null | undefined) => ceilingOf(room).color ?? CEILING_WHITE;
