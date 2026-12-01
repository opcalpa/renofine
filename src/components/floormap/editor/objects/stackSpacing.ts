/**
 * "Fördela jämnt" for things stacked over each other (Carl 1 dec: "samma avstånd/space mellan alla hyllplan"): shelves
 * one above the other are spread in height, not across the floor. The lowest and the highest stay where they are and
 * the ones between move, so every opening is equally high whatever their thickness. With fewer than three selected in a
 * compartment, its bottom and top (or the nearest shelf outside the selection) are the ends.
 * Pure: reads shapes, says where each goes.
 */
import type { FloorMapShape } from '../../types';
import { clearBoxOf, type ClearBox } from './objectClearance';
import { compartmentOf } from './boardSnap';

export interface StackSpacing {
  /** New bottoms (mm) per id, only for those that move. */
  bottoms: Map<string, number>;
  /** The free height in each opening (mm) and how many openings there are. */
  gapMM: number;
  openings: number;
}

/** Most of the smaller footprint lies over the other: they stand in the same column. */
function sameColumn(a: ClearBox, b: ClearBox): boolean {
  const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const oy = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  return ox > Math.min(a.maxX - a.minX, b.maxX - b.minX) / 2 && oy > Math.min(a.maxY - a.minY, b.maxY - b.minY) / 2;
}

/** Where the selected stacked things go, or null when they are not one stack over each other. */
export function stackSpacing(objects: FloorMapShape[], shapes: FloorMapShape[]): StackSpacing | null {
  const items = objects
    .map((shape) => ({ shape, box: clearBoxOf(shape) }))
    .filter((x): x is { shape: FloorMapShape; box: ClearBox } => !!x.box)
    .sort((a, b) => a.box.bottom - b.box.bottom);
  if (items.length < 2 || items.length !== objects.length) return null;
  for (let i = 1; i < items.length; i++) {
    if (!sameColumn(items[0].box, items[i].box)) return null;
    if (items[i].box.bottom < items[i - 1].box.top - 1) return null;
  }

  let floor: number;
  let ceiling: number;
  let movers: typeof items;
  if (items.length >= 3) {
    floor = items[0].box.top;
    ceiling = items[items.length - 1].box.bottom;
    movers = items.slice(1, -1);
  } else {
    // Two (or one) in a compartment: its bottom and top, or the nearest shelf outside the selection, are the ends.
    const c = compartmentOf(items[0].shape, shapes);
    if (!c) return null;
    const outside = c.shelves.filter((o) => !items.some((x) => Math.abs(x.box.bottom - o.bottom) < 0.5));
    const low = items[0].box.bottom;
    const high = items[items.length - 1].box.top;
    floor = Math.max(c.floor, ...outside.filter((o) => o.top <= low + 1).map((o) => o.top));
    ceiling = Math.min(c.ceiling, ...outside.filter((o) => o.bottom >= high - 1).map((o) => o.bottom));
    movers = items;
  }
  const thick = movers.reduce((sum, x) => sum + (x.box.top - x.box.bottom), 0);
  const openings = movers.length + 1;
  const gap = (ceiling - floor - thick) / openings;
  if (gap < 1) return null;

  const bottoms = new Map<string, number>();
  let at = floor;
  for (const x of movers) {
    const bottom = Math.round(at + gap);
    if (Math.abs(bottom - x.box.bottom) >= 0.5) bottoms.set(x.shape.id, bottom);
    at += gap + (x.box.top - x.box.bottom);
  }
  return { bottoms, gapMM: Math.round(gap), openings };
}
