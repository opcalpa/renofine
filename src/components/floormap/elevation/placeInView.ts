/**
 * Where a click in the wall view puts a unit (F215): wholly on the wall the
 * view shows, never hanging past its end, and at a height the room offers.
 * The snapping to corners and neighbours is the plan's (`snapAlongWall`);
 * this keeps the result inside the view, whose ends are the room's corners
 * even when the wall itself runs on into the next room.
 *
 * Pure: millimetres in, millimetres out.
 */

/** A unit's left edge in the view, kept on the wall: 0 … length − width (a unit wider than the wall starts at 0). */
export function keepInView(leftMm: number, widthMm: number, viewLengthMm: number): number {
  return Math.max(0, Math.min(viewLengthMm - widthMm, leftMm));
}

/**
 * The height a clicked unit gets: the nearest of the room's heights (the
 * floor, the worktop, under the wall units, its own default) when the click
 * is within reach, the click's height otherwise. A base unit clicked a little
 * above the floor stands on the floor.
 */
export function settleBottom(bottomMm: number, targetsMm: number[], reachMm: number): number {
  let best = bottomMm;
  let bestD = reachMm;
  for (const t of targetsMm) {
    const d = Math.abs(bottomMm - t);
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return Math.max(0, best);
}
