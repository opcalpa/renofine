/**
 * The plan on the sheet, without what lies around it.
 *
 * A sale plan prints a legend of symbols, a scale bar, a key plan of the
 * building and a header box beside the flat, and read at the plan's scale
 * each of them is "walls" — and the header box a 3 m² "room" (Carl's ten
 * sale plans, 2026-10-15). Walls that touch are one drawing, and so are the
 * walls round one room (a plan's corners are often unpaired wall body, so its
 * walls need not touch at all); a drawing much
 * smaller than the largest is not part of the plan, and neither is anything
 * found inside it. A second plan of real size on the same sheet (the US set's
 * basement beside the first floor) stays.
 *
 * Pure, mm in and out.
 */
import type { DetectResult, Point } from './rooms.ts';

/** Walls closer than this are one drawing (a door opening, a balcony's railing). */
const LINK_MM = 600;
/** A room reaches this far past its outline to the walls round it. */
const ROOM_PAD_MM = 150;
/** A drawing this share of the largest one's wall length, or more, is a plan. */
const KEEP_SHARE = 0.1;

type Box = { x0: number; y0: number; x1: number; y1: number };

export function mainPlanOnly(result: DetectResult): DetectResult {
  const strips = result.walls;
  if (strips.length < 2) return result;
  const wallBoxes: Box[] = strips.map((s) => {
    const pad = s.thicknessMm / 2 + LINK_MM / 2;
    return { x0: Math.min(s.x1, s.x2) - pad, y0: Math.min(s.y1, s.y2) - pad, x1: Math.max(s.x1, s.x2) + pad, y1: Math.max(s.y1, s.y2) + pad };
  });
  // Rooms join the walls round them; they weigh nothing themselves.
  const roomBoxes: Box[] = result.rooms.map((r) => {
    const xs = r.points.map((p) => p.x), ys = r.points.map((p) => p.y);
    return { x0: Math.min(...xs) - ROOM_PAD_MM, y0: Math.min(...ys) - ROOM_PAD_MM, x1: Math.max(...xs) + ROOM_PAD_MM, y1: Math.max(...ys) + ROOM_PAD_MM };
  });
  const boxes = [...wallBoxes, ...roomBoxes];
  const parent = boxes.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[a].x0 - boxes[b].x0);
  // Sweep along x: only boxes whose x-ranges overlap can touch.
  for (let k = 0; k < order.length; k++) {
    const a = boxes[order[k]];
    for (let m = k + 1; m < order.length && boxes[order[m]].x0 <= a.x1; m++) {
      const b = boxes[order[m]];
      if (b.y0 <= a.y1 && b.y1 >= a.y0) parent[find(order[k])] = find(order[m]);
    }
  }
  const length = new Map<number, number>();
  const extent = new Map<number, Box>();
  boxes.forEach((b, i) => {
    const r = find(i);
    const s = strips[i];
    length.set(r, (length.get(r) ?? 0) + (s ? Math.hypot(s.x2 - s.x1, s.y2 - s.y1) : 0));
    const e = extent.get(r);
    extent.set(r, e ? { x0: Math.min(e.x0, b.x0), y0: Math.min(e.y0, b.y0), x1: Math.max(e.x1, b.x1), y1: Math.max(e.y1, b.y1) } : { ...b });
  });
  const largest = Math.max(...length.values());
  const kept = [...length].filter(([, l]) => l >= largest * KEEP_SHARE).map(([r]) => r);
  if (kept.length === length.size) return result;
  const keptSet = new Set(kept);
  const areas = kept.map((r) => extent.get(r)!);
  const inPlan = (p: Point) => areas.some((b) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1);
  const mid = (l: { x1: number; y1: number; x2: number; y2: number }) => ({ x: (l.x1 + l.x2) / 2, y: (l.y1 + l.y2) / 2 });
  const centre = (pts: Point[]) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });
  return {
    ...result,
    walls: strips.filter((_, i) => keptSet.has(find(i))),
    doors: result.doors.filter((d) => inPlan(mid(d))),
    passages: result.passages.filter((d) => inPlan(mid(d))),
    rooms: result.rooms.filter((r) => inPlan(centre(r.points))),
    fixtures: result.fixtures.filter((f) => inPlan({ x: f.x, y: f.y })),
    bodies: result.bodies.filter((b) => b.length > 0 && inPlan(centre(b))),
  };
}
