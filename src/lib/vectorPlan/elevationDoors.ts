/**
 * Doors in an elevation view: a frame (or a leaf) standing on the floor line,
 * door-wide and door-high. A wall with a door is told apart from the wall
 * opposite it, which is often exactly as long — the bathroom's door wall from
 * its vanity wall, the WC's door wall from the one behind the toilet.
 *
 * A fixture in front can hide the lower part of a jamb (the toilet in front of
 * a WC door): one jamb reaching the floor is enough, the other need only come
 * down most of the way.
 *
 * Pure, page points in, mm from the view's left end out.
 */

import type { Segment } from './segments.ts';

export interface ElevationDoor {
  leftMm: number;
  rightMm: number;
}

const DOOR_WIDTH_MM: [number, number] = [550, 1150];
const DOOR_HEIGHT_MM: [number, number] = [1850, 2350];
/** A jamb hidden behind a fixture still comes down this share of the door's height. */
const JAMB_SHARE = 0.55;
/** Line ends meet within this, page points. */
const TOL_PT = 3;

export function elevationDoors(
  segments: Segment[],
  view: { x0: number; x1: number; floorY: number },
  mmPerPt: number,
): ElevationDoor[] {
  const mm = (pt: number) => pt * mmPerPt;
  const inView = (x: number) => x >= view.x0 - TOL_PT && x <= view.x1 + TOL_PT;
  const tops = segments.filter((s) => {
    if (Math.abs(s.y1 - s.y2) > 0.3 || !inView(s.x1) || !inView(s.x2)) return false;
    const w = mm(Math.abs(s.x2 - s.x1)), h = mm(view.floorY - s.y1);
    return w >= DOOR_WIDTH_MM[0] && w <= DOOR_WIDTH_MM[1] && h >= DOOR_HEIGHT_MM[0] && h <= DOOR_HEIGHT_MM[1];
  });
  const verticals = segments.filter((s) => Math.abs(s.x1 - s.x2) <= 0.3 && inView(s.x1));
  /** A jamb down from (x, y): how far toward the floor it comes, as a share of the door's height. */
  const jamb = (x: number, y: number) => {
    let best = 0;
    for (const v of verticals) {
      const lo = Math.min(v.y1, v.y2), hi = Math.max(v.y1, v.y2);
      if (Math.abs(v.x1 - x) > TOL_PT || Math.abs(lo - y) > TOL_PT) continue;
      best = Math.max(best, (hi - y) / (view.floorY - y));
    }
    return best;
  };
  const doors: ElevationDoor[] = [];
  for (const t of tops) {
    const xa = Math.min(t.x1, t.x2), xb = Math.max(t.x1, t.x2);
    const a = jamb(xa, t.y1), b = jamb(xb, t.y1);
    const reachesFloor = (share: number) => share >= 1 - TOL_PT / (view.floorY - t.y1);
    if (!(Math.min(a, b) >= JAMB_SHARE && (reachesFloor(a) || reachesFloor(b)))) continue;
    const door = { leftMm: Math.round(mm(xa - view.x0)), rightMm: Math.round(mm(xb - view.x0)) };
    // A frame and its leaf are one door: keep the outer.
    const same = doors.findIndex((d) => d.leftMm < door.rightMm && door.leftMm < d.rightMm);
    if (same < 0) doors.push(door);
    else if (door.rightMm - door.leftMm > doors[same].rightMm - doors[same].leftMm) doors[same] = door;
  }
  return doors.sort((p, q) => p.leftMm - q.leftMm);
}
