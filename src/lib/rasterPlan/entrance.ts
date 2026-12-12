/**
 * Every home has a way in. A broker's plan often draws the front door as a gap in the outer wall with a line
 * across each face and no leaf: the same marks as a window, and both the window reading and the vision model call
 * it one (Gotlandsgatan 12 dec: the plan came in with four windows and no door to the stairwell).
 *
 * So, only when the reading found no way out of the home at all: a door-wide "window" in the outer wall of the
 * hall (hall, entré, kapprum, korridor) is the front door. One such window, or none: with two the picture does not
 * say which, and nothing is changed.
 *
 * Pure: no DOM, no Node APIs.
 */
import { roomTypeFromName } from '../../components/floormap/utils/roomType.ts';

type Pt = { x: number; y: number };
type Line = { x1: number; y1: number; x2: number; y2: number; thicknessMm?: number };
export type EntranceRoom = { name?: string; points: Pt[]; kind?: string };

/** A front door's width, mm: narrower is a slit of glass, wider a window or a patio door. */
const ENTRANCE_MM = [700, 1300];
/** How far out from the wall's faces the rooms on each side are looked for, mm. */
const BESIDE_MM = 250;

function inside(p: Pt, poly: Pt[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** The rooms on the two sides of an opening's middle (index, or -1 for no room). */
function sides(l: Line, rooms: EntranceRoom[]): [number, number] {
  const len = Math.hypot(l.x2 - l.x1, l.y2 - l.y1) || 1;
  const nx = -(l.y2 - l.y1) / len, ny = (l.x2 - l.x1) / len;
  const mx = (l.x1 + l.x2) / 2, my = (l.y1 + l.y2) / 2;
  const at = (dir: number) => {
    // A step at a time: a room read into the window's niche starts inside the wall, one read to the face a wall away.
    for (let d = 50; d <= (l.thicknessMm ?? 200) + BESIDE_MM; d += 50) {
      const i = rooms.findIndex((r) => inside({ x: mx + dir * d * nx, y: my + dir * d * ny }, r.points));
      if (i >= 0) return i;
    }
    return -1;
  };
  return [at(1), at(-1)];
}

/** An opening with an indoor room on one side and no room on the other: it leads out of the home. */
function leadsOut(l: Line, rooms: EntranceRoom[]): number {
  const [a, b] = sides(l, rooms);
  if ((a < 0) === (b < 0)) return -1;
  const room = Math.max(a, b);
  return rooms[room].kind === 'balcony' ? -1 : room;
}

/**
 * The index of the window that is the home's front door, or -1. `ways`: the doors and openings the reading found.
 */
export function entranceAmongWindows(windows: Line[], ways: Line[], rooms: EntranceRoom[]): number {
  if (ways.some((w) => leadsOut(w, rooms) >= 0)) return -1;
  const found: number[] = [];
  windows.forEach((w, i) => {
    const width = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    if (width < ENTRANCE_MM[0] || width > ENTRANCE_MM[1]) return;
    const room = leadsOut(w, rooms);
    if (room >= 0 && rooms[room].name && roomTypeFromName(rooms[room].name!) === 'hall') found.push(i);
  });
  return found.length === 1 ? found[0] : -1;
}
