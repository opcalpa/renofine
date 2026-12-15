/**
 * The sink and the hob as what they are in a worktop, not grey boxes on it (3D-ronden 8 dec, D4, c-80; kitchen card K6):
 * the sink a thin rim with its bowls sunk through the slab and the tap on its hole behind, the hob a dark glass with its
 * zones. Drawn from the same layout as the plan (`sinkLayout`), in the part kinds the wet room already has.
 *
 * Pure: in the object's own frame in mm, x along its width (0 the middle), y up from the worktop's top, z toward its
 * front (−d/2 the back).
 */
import { sinkLayout } from '../../objectLibrary/grammar/rules';
import { ellipsePts, roundedRectPts, type Pt, type WetPart } from './wetRoomForms';

/** How deep a kitchen bowl goes below the worktop's top. */
export const SINK_BOWL_DEPTH_MM = 180;

/** The bowls' outlines in the sink's own frame: what the worktop is cut for, and what hangs below it. */
export function sinkBowlOutlines(w: number, d: number, bowls?: number): Pt[][] {
  return sinkLayout(w, d, bowls).bowls.map((b) => roundedRectPts(b.w, b.h, b.r, b.x + b.w / 2 - w / 2, b.y + b.h / 2 - d / 2));
}

export function sinkParts(w: number, d: number, h: number, bowls?: number): WetPart[] {
  const { bowls: layout, tap } = sinkLayout(w, d, bowls);
  const holes = sinkBowlOutlines(w, d, bowls);
  const wall = 1.5;
  const parts: WetPart[] = [
    // The rim, half a millimetre proud of the worktop so the two faces never fight.
    { t: 'slab', outline: roundedRectPts(w, d, 6), holes, y0: 0.5, h: 1.5, surface: 'body' },
  ];
  layout.forEach((b, i) => {
    const cx = b.x + b.w / 2 - w / 2;
    const cz = b.y + b.h / 2 - d / 2;
    parts.push(
      // The bowl's sides down through the slab, and its floor with the drain.
      { t: 'slab', outline: holes[i], holes: [roundedRectPts(b.w - 2 * wall, b.h - 2 * wall, Math.max(0, b.r - wall), cx, cz)], y0: -SINK_BOWL_DEPTH_MM, h: SINK_BOWL_DEPTH_MM + 0.5, surface: 'inner' },
      { t: 'slab', outline: holes[i], holes: [], y0: -SINK_BOWL_DEPTH_MM, h: wall, surface: 'inner' },
      { t: 'slab', outline: ellipsePts(b.drainX - w / 2, b.drainY - d / 2, b.drainR, b.drainR, 24), holes: [], y0: -SINK_BOWL_DEPTH_MM + wall, h: 0.5, surface: 'dark' }
    );
  });
  // The tap on its hole behind the bowls, its spout reaching over the first bowl.
  const tz = tap.y - d / 2;
  const rise = Math.max(120, Math.min(260, h * 1.2));
  const reach = Math.min(200, Math.max(80, (layout[0]?.y ?? d / 3) + (layout[0]?.h ?? 0) / 3 - tap.y));
  parts.push(
    { t: 'column', x: tap.x - w / 2, z: tz, rx: 26, rz: 26, y0: 0, h: 50, taper: 1, surface: 'body' },
    { t: 'tube', from: [tap.x - w / 2, 50, tz], to: [tap.x - w / 2, rise, tz], r: 12, surface: 'body' },
    { t: 'tube', from: [tap.x - w / 2, rise, tz], to: [tap.x - w / 2, rise, tz + reach], r: 9, surface: 'body' }
  );
  return parts;
}

/** An extractor on the wall: the lip, the sloping canopy and the duct the wall view draws (rules.ts, 'hood'). */
export function hoodParts(w: number, d: number, h: number): WetPart[] {
  const canopy = Math.min(h * 0.35, 160);
  const lip = Math.min(40, canopy * 0.3);
  const ductW = Math.min(w * 0.4, 300);
  const ductD = Math.min(d * 0.6, ductW);
  return [
    { t: 'block', x: 0, y: lip / 2, z: 0, w, h: lip, d, surface: 'body' },
    { t: 'canopy', w, d, tw: ductW, td: ductD, y0: lip, h: canopy - lip, surface: 'body' },
    { t: 'block', x: 0, y: (canopy + h) / 2, z: -d / 2 + ductD / 2, w: ductW, h: h - canopy, d: ductD, surface: 'body' },
  ];
}

/** A hob (and a stove's top): dark glass flush on the top, four zones as thin light rings, as the plan draws them. */
export function hobParts(w: number, d: number): WetPart[] {
  const big = Math.min(w, d) * 0.17;
  const small = Math.min(w, d) * 0.12;
  const ring = (fx: number, fz: number, r: number): WetPart => ({
    t: 'slab',
    outline: ellipsePts(w * fx - w / 2, d * fz - d / 2, r, r, 48),
    holes: [ellipsePts(w * fx - w / 2, d * fz - d / 2, r - 4, r - 4, 48)],
    y0: 4.5,
    h: 0.5,
    surface: 'inner',
  });
  return [
    { t: 'slab', outline: roundedRectPts(w, d, 8), holes: [], y0: 0.5, h: 4, surface: 'dark' },
    ring(0.28, 0.3, big),
    ring(0.72, 0.3, small),
    ring(0.28, 0.7, small),
    ring(0.72, 0.7, big),
  ];
}
