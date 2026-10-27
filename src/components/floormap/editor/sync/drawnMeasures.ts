/**
 * Which measures on a rooms row the drawing wrote (room-area-stale-efter-geometri-radering).
 *
 * The planner records what it wrote beside the value (`drawn_area_sqm`,
 * `drawn_perimeter_mm`). When the drawn room is deleted, a measure still equal
 * to what the drawing wrote is taken off the row: nothing on any plan backs it
 * any more, so it must not stand there looking measured. A measure typed by
 * hand differs from the record (or has none) and is left alone.
 */
type Dimensions = Record<string, unknown>;

/** The record to keep beside what the planner writes. */
export function drawnRecord(areaSqm: number, perimeterMm: number): Dimensions {
  return { drawn_area_sqm: areaSqm, drawn_perimeter_mm: perimeterMm };
}

/** The row's dimensions without what the drawing wrote; null when nothing changes. */
export function withoutDrawnMeasures(dimensions: Dimensions | null | undefined): Dimensions | null {
  if (!dimensions) return null;
  const drawnArea = dimensions.drawn_area_sqm;
  const drawnPerimeter = dimensions.drawn_perimeter_mm;
  if (typeof drawnArea !== 'number' && typeof drawnPerimeter !== 'number') return null;
  const next: Dimensions = { ...dimensions };
  const fromDrawing = typeof drawnArea === 'number' && dimensions.area_sqm === drawnArea;
  if (fromDrawing) {
    delete next.area_sqm;
    delete next.takeoff;
    delete next.drawn_openings_sqm;
  }
  if (typeof drawnPerimeter === 'number' && dimensions.perimeter_mm === drawnPerimeter) delete next.perimeter_mm;
  delete next.drawn_area_sqm;
  delete next.drawn_perimeter_mm;
  return next;
}

/**
 * The room's ceiling height, one truth (beslut 27 okt § 9c): while a drawing backs the row
 * (it wrote the area) the walls' height is the ceiling, read-only in the room form; otherwise
 * the height typed on the row. The plan's panel and the room form never show two numbers.
 */
export function roomCeiling(
  dimensions: Dimensions | null | undefined,
  typedMm: number | null | undefined,
  fallbackMm = 2400
): { mm: number; fromWalls: boolean } {
  const walls = dimensions?.drawn_ceiling_mm;
  if (typeof dimensions?.drawn_area_sqm === 'number' && typeof walls === 'number' && walls > 0) {
    return { mm: walls, fromWalls: true };
  }
  return { mm: typedMm || fallbackMm, fromWalls: false };
}
