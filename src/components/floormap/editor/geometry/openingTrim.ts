/**
 * Karm och foder (domen 8 dec § 3). The karm is the frame in the wall's hole and every door and window has one; the
 * foder is the trim round the opening on the wall's face, and that is what differs between homes. Stored on the
 * opening (`metadata.trim`); unset, the kind decides: a door or window has foder, a passage none, an inner window
 * neither foder nor a visible karm.
 *
 * Both sides alike is the standard (Carl 8 dec), and each side can differ: `back` holds the other side when it does
 * (no foder, another sort, another width). Counted per wall side that faces a room: two uprights and a head on a
 * door, four pieces round a window, each cut long enough for its mitred corners.
 *
 * Widths: the builders' merchants' range, not a memory (checked 8 dec 2026). 12 × 56 is the standard white foder
 * (Bauhaus/Moelven, Ahlsell, Hornbach, Bygghemma); Ahlsell also has 12 × 43 and 12 × 69; Bauhaus has a 16 × 100 MDF.
 */

import type { FloorMapShape } from '../../types';
import type { PaintSpec } from '@/lib/paintColour';
import { samePaint } from '@/lib/paintColour';
import { hasSill, openingHeights, OPENING_DEFAULT_WIDTH_MM } from './openingGeometry';
import { isInnerWindow } from './openingName';
import { roomsBesideWall } from './wallSides';

export type TrimKind = 'smooth' | 'profiled';
export const TRIM_KINDS: { value: TrimKind; labelKey: string; fallback: string }[] = [
  { value: 'smooth', labelKey: 'trim.kind.smooth', fallback: 'slät' },
  { value: 'profiled', labelKey: 'trim.kind.profiled', fallback: 'profilerad' },
];
export const TRIM_WIDTHS_MM = [43, 56, 69, 100] as const;

/** One side's foder: 0 mm = none on that side. */
export interface TrimSide {
  widthMM: number;
  kind: TrimKind;
}

export interface OpeningTrim extends TrimSide {
  /** Drawing hex; null = the standard white. */
  color?: string | null;
  paint?: PaintSpec | null;
  /** The other side when it differs; unset = the same as this side. */
  back?: TrimSide | null;
}

export const DEFAULT_TRIM: OpeningTrim = { widthMM: 56, kind: 'smooth', color: null, paint: null };
const NO_TRIM: OpeningTrim = { ...DEFAULT_TRIM, widthMM: 0 };

/** What the kind gives when nothing is chosen: doors and windows have foder; a passage, a niche, an inner window none. */
export function defaultTrimFor(opening: FloorMapShape, shapes: FloorMapShape[]): OpeningTrim {
  const kind = opening.openingKind ?? 'door';
  if (kind === 'passage' || kind === 'niche') return NO_TRIM;
  if (isInnerWindow(opening, shapes)) return NO_TRIM;
  return DEFAULT_TRIM;
}

/** The opening's foder: its own when chosen, else its kind's. */
export function trimOf(opening: FloorMapShape, shapes: FloorMapShape[]): { trim: OpeningTrim; chosen: boolean } {
  const own = opening.metadata?.trim as Partial<OpeningTrim> | undefined;
  if (own && typeof own.widthMM === 'number') return { trim: { ...DEFAULT_TRIM, ...own } as OpeningTrim, chosen: true };
  return { trim: defaultTrimFor(opening, shapes), chosen: false };
}

/** A side as bought: width, kind and colour (the colour is the opening's, both sides). */
export interface TrimSort {
  widthMM: number;
  kind: TrimKind;
  color: string | null;
  paint: PaintSpec | null;
}

export const sameTrimSort = (a: TrimSort, b: TrimSort): boolean =>
  a.widthMM === b.widthMM && a.kind === b.kind && (a.color ?? null) === (b.color ?? null) && samePaint(a.paint, b.paint);

/** Length of one side's foder, mm: uprights and head on a door, four pieces round a window, mitred corners. */
export function trimSideLengthMM(opening: FloorMapShape, widthMM: number): number {
  if (widthMM <= 0) return 0;
  const kind = opening.openingKind ?? 'door';
  const w = (opening.metadata?.widthMM as number | undefined) ?? OPENING_DEFAULT_WIDTH_MM[kind] ?? 900;
  const { heightMM: h } = openingHeights(opening);
  return hasSill(kind) ? 2 * (h + 2 * widthMM) + 2 * (w + 2 * widthMM) : 2 * (h + widthMM) + (w + 2 * widthMM);
}

/**
 * The foder on each wall side of the opening that faces a room, as bought. A door with no rooms drawn counts both
 * sides, a window one. Sides with no foder are left out.
 */
export function trimSides(opening: FloorMapShape, shapes: FloorMapShape[]): { side: 'front' | 'back'; sort: TrimSort; lengthMM: number }[] {
  const { trim } = trimOf(opening, shapes);
  const wall = shapes.find((s) => s.id === opening.parentWallId);
  const rooms = wall ? roomsBesideWall(wall, shapes, wall.planId ?? null) : { front: null, back: null };
  const none = !rooms.front && !rooms.back;
  const window = hasSill(opening.openingKind ?? 'door');
  const faces: ('front' | 'back')[] = none ? (window ? ['front'] : ['front', 'back']) : (['front', 'back'] as const).filter((s) => !!rooms[s]);
  const out: { side: 'front' | 'back'; sort: TrimSort; lengthMM: number }[] = [];
  for (const side of faces) {
    const own: TrimSide = side === 'back' && trim.back ? trim.back : trim;
    if (own.widthMM <= 0) continue;
    out.push({
      side,
      sort: { widthMM: own.widthMM, kind: own.kind, color: trim.color ?? null, paint: trim.paint ?? null },
      lengthMM: trimSideLengthMM(opening, own.widthMM),
    });
  }
  return out;
}
