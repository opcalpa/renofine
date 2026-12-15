/**
 * Dimension chains along the objects on a wall (Jossi's AA: 13 · 800 · 13 ·
 * 600 · 600 …): what a joiner builds from. One chain per row — units standing
 * on the floor, and units hung on the wall — each running corner → object
 * edges and the gaps between them → corner.
 *
 * Pure: positions in mm along the wall, so it is tested without Konva.
 * Small things (outlets, switches, lamps) are not part of a run; an object
 * inside another's span (a sink on its base unit, an oven in its housing)
 * adds no edges of its own.
 */

export interface ChainItem {
  /** Left edge along the wall, mm from the wall's start as seen from the room. */
  leftMM: number;
  widthMM: number;
  heightMM: number;
  /** Underside above the floor, mm. */
  bottomMM: number;
}

export interface ChainSpan {
  fromMM: number;
  toMM: number;
  /** A run of objects, or the gap/air beside them. */
  kind: 'object' | 'gap';
}

export interface ObjectChain {
  row: 'floor' | 'wall';
  spans: ChainSpan[];
}

/** Below this an object is a fitting (outlet, switch), not a unit in the run. */
const MIN_UNIT_MM = 150;
/** Standing on the floor: a plinth or feet, not hung. */
const FLOOR_ROW_MAX_BOTTOM_MM = 300;
/** How close a thing's underside is to a unit's top to count as standing on it (worktop between). */
const RESTS_ON_MM = 80;

function rowSpans(items: ChainItem[], wallLengthMM: number): ChainSpan[] {
  const sorted = items
    .map((i) => ({ from: Math.max(0, i.leftMM), to: Math.min(wallLengthMM, i.leftMM + i.widthMM) }))
    .filter((i) => i.to > i.from)
    .sort((a, b) => a.from - b.from || b.to - a.to);
  const spans: ChainSpan[] = [];
  let at = 0;
  for (const it of sorted) {
    if (it.to <= at) continue; // inside the previous unit's span
    const from = Math.max(it.from, at);
    if (from - at >= 1) spans.push({ fromMM: at, toMM: from, kind: 'gap' });
    spans.push({ fromMM: from, toMM: it.to, kind: 'object' });
    at = it.to;
  }
  if (spans.length && wallLengthMM - at >= 1) spans.push({ fromMM: at, toMM: wallLengthMM, kind: 'gap' });
  return spans;
}

/** The floor row and the wall-hung row along one wall; a row with no units is left out. */
export function objectChains(items: ChainItem[], wallLengthMM: number): ObjectChain[] {
  const units = items.filter((i) => i.widthMM >= MIN_UNIT_MM && i.heightMM >= MIN_UNIT_MM);
  const floor = units.filter((u) => u.bottomMM < FLOOR_ROW_MAX_BOTTOM_MM);
  // A sink or hob standing on a floor unit belongs to that unit, not to the hung row, also when it is wider than the
  // unit or sits a little beside it: it then cut the wall cabinets' numbers to 697 and 503 (review 16 dec).
  const onFloorUnit = (u: ChainItem) =>
    floor.some(
      (f) =>
        Math.min(u.leftMM + u.widthMM, f.leftMM + f.widthMM) - Math.max(u.leftMM, f.leftMM) > 1 &&
        Math.abs(u.bottomMM - (f.bottomMM + f.heightMM)) <= RESTS_ON_MM
    );
  // An oven built into a tall unit is inside the floor row's span: no hung row of its own over it.
  const insideFloorUnit = (u: ChainItem) =>
    floor.some(
      (f) =>
        u.leftMM >= f.leftMM - 1 &&
        u.leftMM + u.widthMM <= f.leftMM + f.widthMM + 1 &&
        u.bottomMM + u.heightMM <= f.bottomMM + f.heightMM + 1
    );
  const hung = units.filter((u) => u.bottomMM >= FLOOR_ROW_MAX_BOTTOM_MM && !onFloorUnit(u) && !insideFloorUnit(u));
  const rows: ObjectChain[] = [
    { row: 'floor', spans: rowSpans(floor, wallLengthMM) },
    { row: 'wall', spans: rowSpans(hung, wallLengthMM) },
  ];
  return rows.filter((r) => r.spans.length > 0);
}

/** Below this many pixels a span's number does not fit between its ticks. */
export const CHAIN_LABEL_MIN_PX = 24;

/**
 * Where each span's number goes: between its ticks when it fits, otherwise
 * outside the chain at its ends (the 100 mm to the corner) or lifted above
 * the line in the middle. Every span gets its number, so the chain read on
 * paper adds up to the wall (Code varv 4, F404: 600 · 600 · 600 of 1 900).
 */
export type ChainLabelPlace = 'inside' | 'beforeStart' | 'afterEnd' | 'above';

export function chainLabelPlaces(spans: ChainSpan[], pxPerMm: number, minPx = CHAIN_LABEL_MIN_PX): ChainLabelPlace[] {
  return spans.map((sp, i) => {
    if ((sp.toMM - sp.fromMM) * pxPerMm >= minPx) return 'inside';
    if (i === 0) return 'beforeStart';
    if (i === spans.length - 1) return 'afterEnd';
    return 'above';
  });
}
