/**
 * Walls are filled, cabinets are hollow.
 *
 * In a raster plan a kitchen counter, a wardrobe or a shower tray is drawn as
 * two parallel lines 60–400 mm apart, exactly like a wall, and the thickness
 * rule pairs it up as one. The ink tells them apart: most plans fill their
 * walls (black or grey poché) and leave furniture white inside. So each
 * candidate pair is sampled between its faces; lines that only ever pair into
 * hollow strips go on HOLLOW_LAYER, lines with at least one filled pair on
 * WALL_LAYER, and the engine pairs WALL_LAYER only (DetectOptions.wallLayers).
 *
 * Plans that draw walls as empty double lines have nothing to measure: when
 * less than half of the paired length is filled, nothing is tagged.
 */

import type { Segment } from '../vectorPlan/segments.ts';
import { findWallStrips, toLine, withDefaults, type DetectOptions, type Line } from '../vectorPlan/rooms.ts';

export const WALL_LAYER = 'raster-wall';
export const HOLLOW_LAYER = 'raster-hollow';

/** A pair is a wall when this share of its samples lands on ink. */
const FILLED = 0.6;
/** The plan fills its walls when this share of all paired length is filled. */
const FILLED_STYLE = 0.5;
const SAMPLES_PER_STRIP = 24;
/** Grey poché counts as fill: anything clearly darker than paper. */
const PAPER_MARGIN = 200;

/** Luminance under which a pixel is fill, from the line extractor's ink threshold. */
export function fillLevel(inkThreshold: number): number {
  return Math.max(inkThreshold + 1, PAPER_MARGIN);
}

export interface FillTagResult {
  segments: Segment[];
  /** Share of paired face length that is filled, 0–1. */
  filledShare: number;
  /** False when the plan does not fill its walls and nothing was tagged. */
  applied: boolean;
  hollowStrips: number;
}

/**
 * @param ink   true where the image has ink, in SEGMENT units (the caller maps
 *              back through any padding).
 */
export function tagFilledWalls(
  segments: Segment[],
  ink: (x: number, y: number) => boolean,
  mmPerUnit: number,
  detect: DetectOptions = {},
): FillTagResult {
  const o = withDefaults(detect);
  const lines: (Line & { seg: number })[] = [];
  segments.forEach((s, i) => {
    const l = toLine(s, mmPerUnit);
    if (l) lines.push({ ...l, seg: i });
  });
  const strips = findWallStrips(lines, o) as unknown as Array<{
    strip: { x1: number; y1: number; x2: number; y2: number; thicknessMm: number };
    line: Line & { seg: number };
    partner: Line & { seg: number };
  }>;

  let filledLen = 0, totalLen = 0, hollowStrips = 0;
  const filledSeg = new Set<number>();
  const pairedSeg = new Set<number>();
  for (const f of strips) {
    const { x1, y1, x2, y2, thicknessMm } = f.strip;
    const L = Math.hypot(x2 - x1, y2 - y1);
    if (L === 0) continue;
    const nx = -(y2 - y1) / L, ny = (x2 - x1) / L;
    let hits = 0, n = 0;
    for (let k = 0; k < SAMPLES_PER_STRIP; k++) {
      const t = (k + 0.5) / SAMPLES_PER_STRIP;
      // Mid-line and a quarter of the thickness to each side: a wall's poché
      // fills all three; a cabinet's inner divider line hits one at most.
      for (const off of [-0.25, 0, 0.25]) {
        const x = x1 + (x2 - x1) * t + nx * thicknessMm * off;
        const y = y1 + (y2 - y1) * t + ny * thicknessMm * off;
        n++;
        if (ink(x / mmPerUnit, y / mmPerUnit)) hits++;
      }
    }
    const filled = hits / n >= FILLED;
    totalLen += L;
    pairedSeg.add(f.line.seg).add(f.partner.seg);
    if (filled) {
      filledLen += L;
      filledSeg.add(f.line.seg).add(f.partner.seg);
    } else hollowStrips++;
  }
  const filledShare = totalLen ? filledLen / totalLen : 0;
  if (filledShare < FILLED_STYLE) return { segments, filledShare, applied: false, hollowStrips };
  return {
    segments: segments.map((s, i) =>
      pairedSeg.has(i) ? { ...s, layer: filledSeg.has(i) ? WALL_LAYER : HOLLOW_LAYER } : s,
    ),
    filledShare,
    applied: true,
    hollowStrips,
  };
}
