/**
 * Where the selection's row sits: above the selection, high enough that the rotation grip (26 px
 * above the box) stays visible under it, or below when above would leave the canvas. And never on
 * a neighbouring room's name (blind review 3b: the bathroom's row covered "Hall"): of the two
 * edges the free one wins, and with both taken the one that covers least.
 */

export type ScreenBox = { x0: number; y0: number; x1: number; y1: number };

export const ABOVE_PX = 84;
export const BELOW_PX = 40;
const EDGE_PX = 8;

const overlap = (a: ScreenBox, b: ScreenBox) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

export function rowTop(
  anchor: { y: number; bottom: number },
  row: { height: number; x0: number; x1: number },
  canvasHeight: number,
  avoid: ScreenBox[] = [],
): number {
  // A row that wrapped to two lines is taller: keep the same clearance above the grip.
  const above = anchor.y - Math.max(ABOVE_PX, row.height + BELOW_PX);
  const below = anchor.bottom + BELOW_PX;
  const fits = [above, below].filter((top) => top >= EDGE_PX && top + row.height <= canvasHeight - EDGE_PX);
  if (fits.length === 0) return above >= EDGE_PX ? above : EDGE_PX;
  const covered = (top: number) => {
    const box = { x0: row.x0, y0: top, x1: row.x1, y1: top + row.height };
    return avoid.reduce((sum, b) => sum + overlap(box, b), 0);
  };
  return fits.reduce((best, top) => (covered(top) < covered(best) ? top : best));
}

/** The tool rail's right edge in `parent`'s pixels (0 without a rail): a wide row starts right of it. */
export function railEdge(parent: HTMLElement): number {
  const rail = document.querySelector('[data-testid="editor-v2-toolbar"]')?.getBoundingClientRect();
  const origin = parent.getBoundingClientRect();
  return rail && rail.width > 0 ? Math.max(0, rail.right - origin.left) : 0;
}

/**
 * The HTML in the canvas's corners (the legend, the tool rail), in `parent`'s pixels: the row keeps
 * off it, so a room's row never lands on the legend (blind review 22 okt). Each box is listed three
 * times, so covering the legend weighs more than covering half a room name.
 */
export function cornerOverlays(parent: HTMLElement): ScreenBox[] {
  const origin = parent.getBoundingClientRect();
  const out: ScreenBox[] = [];
  for (const id of ['legend-dock', 'editor-v2-toolbar']) {
    const r = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
    if (!r || r.width === 0) continue;
    const box = { x0: r.left - origin.left, y0: r.top - origin.top, x1: r.right - origin.left, y1: r.bottom - origin.top };
    out.push(box, box, box);
  }
  return out;
}
