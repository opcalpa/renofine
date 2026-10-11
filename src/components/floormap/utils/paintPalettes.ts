/**
 * The colour picker's "Förval": named palettes of swatches. One today (the
 * common wall colours); popular ranges (a maker's best-sellers, NCS whites,
 * RAL classics) are added here as palettes without touching the picker.
 */

import { WALL_PAINT_CHIPS, type WallPaintChip } from './roomFinish';

export interface PaintPalette {
  id: string;
  labelKey: string;
  fallback: string;
  chips: WallPaintChip[];
}

export const PAINT_PALETTES: PaintPalette[] = [
  { id: 'common', labelKey: 'paint.palette.common', fallback: 'Vanliga väggfärger', chips: WALL_PAINT_CHIPS },
];

/** The swatch with this hex in any palette, for naming a picked colour. */
export const paletteChip = (hex: string | null | undefined): WallPaintChip | null =>
  (hex && PAINT_PALETTES.flatMap((p) => p.chips).find((c) => c.hex.toLowerCase() === hex.toLowerCase())) || null;
