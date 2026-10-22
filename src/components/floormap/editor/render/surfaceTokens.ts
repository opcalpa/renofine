/**
 * The board's colours for the Konva layers, read from the `--rf-*` tokens in
 * index.css so the canvas and the HTML around it share one source. The
 * fallbacks are the same values, for a test or a moment before styles load.
 */

export interface SurfaceTokens {
  board: string;
  sheet: string;
  sheetEdge: string;
  gridInk: string;
}

/**
 * The wash a room's colour gets on the sheet (roomTone.ts): the hue stays, the
 * saturation is capped and the tone lifted to a pale wash.
 */
export const ROOM_WASH = {
  maxSaturation: 0.42,
  minLightness: 0.885,
  maxLightness: 0.94,
} as const;

const FALLBACK: SurfaceTokens = {
  board: '#ECE9E2',
  sheet: '#FFFFFF',
  sheetEdge: 'rgba(26, 20, 10, 0.16)',
  gridInk: '#1A140A',
};

let cached: SurfaceTokens | null = null;

export function surfaceTokens(): SurfaceTokens {
  if (cached) return cached;
  if (typeof document === 'undefined') return FALLBACK;
  const css = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const tokens = {
    board: read('--rf-board', FALLBACK.board),
    sheet: read('--rf-sheet', FALLBACK.sheet),
    sheetEdge: read('--rf-sheet-edge', FALLBACK.sheetEdge),
    gridInk: read('--rf-grid-ink', FALLBACK.gridInk),
  };
  // Only keep what came from the stylesheet; a read before it loaded tries again.
  if (css.getPropertyValue('--rf-board').trim()) cached = tokens;
  return tokens;
}
