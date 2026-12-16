/**
 * Which wall an imported fixture stands against, in the wall-relative form the
 * elevation view reads (mm along the wall, mm out from its centre line).
 *
 * A kitchen unit, a wardrobe or a bathtub drawn with its back to a wall is
 * hosted by that wall, exactly as if the user had dropped it there: it shows up
 * in the wall view and moves with the wall. A fixture standing free in the room
 * gets no host.
 */

import type { Fixture } from './fixtureShapes.ts';
import type { PlanOpening, PlanWall } from './planWalls.ts';

export interface FixtureOnWall {
  wallIndex: number;
  /** Along the wall from (x1, y1) to the fixture's near end, mm. */
  distanceFromWallStart: number;
  /** From the wall's centre line to the fixture's back, signed along the wall's left normal, mm. */
  perpendicularOffset: number;
  width: number;
  depth: number;
  /** The wall's direction, degrees — what a wall-hosted object is rotated to. */
  rotationDeg: number;
}

/** Back to wall face: a drawn gap up to this is still "against the wall". */
const MAX_GAP_MM = 150;
/** The back may overlap the face line by this much (drawing tolerance). */
const MAX_OVERLAP_MM = 60;
const PARALLEL = Math.sin((5 * Math.PI) / 180);

/**
 * Nothing stands with its back in a doorway: a wall where a door or passage opens behind the fixture is no host
 * (Gotlandsgatan 14 dec: the wc was put against the wall its door sits in, bowl into the door). Then the nearest wall
 * without one, either way round and a little further off, takes it, flush against its face. With none, the nearest
 * wall holds as before.
 */
export function hostWall(f: Fixture, walls: PlanWall[], openings: PlanOpening[] = []): FixtureOnWall | null {
  const free = (w: PlanWall, i: number, h: FixtureOnWall) => !inDoorway(h, w, openings.filter((o) => o.wallIndex === i));
  const long = f.rotationDeg === 0 ? { x: 1, y: 0 } : { x: 0, y: 1 };
  const short = { x: long.y, y: long.x };
  const big = Math.max(f.w, f.h), small = Math.min(f.w, f.h);
  const pick = (ok: Ok) => {
    const along = hostAlong(f, walls, long, big, small, { ok });
    // A wall-hung toilet (rounded) is deeper than it is wide: its back may be the short side.
    if (!f.rounded) return along.host;
    const across = hostAlong(f, walls, short, small, big, { ok });
    return across.gap < along.gap ? across.host : along.host;
  };
  const first = pick(free);
  if (first) return first;
  const nearest = pick(() => true);
  if (!nearest) return null;
  const moved = [
    hostAlong(f, walls, long, big, small, { ok: free, maxGap: MOVE_GAP_MM, flush: true }),
    hostAlong(f, walls, short, small, big, { ok: free, maxGap: MOVE_GAP_MM, flush: true }),
  ].sort((a, b) => a.gap - b.gap)[0];
  return moved.host ?? nearest;
}

/** Where the back's direction is known a box read a little too deep (a black hob, its frame with it) is still that wall's. */
const KNOWN_OVERLAP_MM = 150;

/** Which way the side with the back runs: along x or along y. */
export type Back = 'x' | 'y';

/**
 * The nearest wall behind a fixture whose back is known to run along one of `backs` (fixtureRules.ts), clear of every
 * doorway; null when none is within reach. `flush` sets its back on the wall's face.
 */
export function againstWallOn(f: Fixture, walls: PlanWall[], openings: PlanOpening[], backs: Back[], maxGap = MAX_GAP_MM, flush = false): FixtureOnWall | null {
  const ok: Ok = (w, i, h) => !inDoorway(h, w, openings.filter((o) => o.wallIndex === i));
  return backs
    .map((b) => hostAlong(f, walls, b === 'x' ? { x: 1, y: 0 } : { x: 0, y: 1 }, b === 'x' ? f.w : f.h, b === 'x' ? f.h : f.w, { ok, maxGap, maxOverlap: KNOWN_OVERLAP_MM, flush }))
    .sort((a, b) => a.gap - b.gap)[0].host;
}

/** Out of a doorway a fixture may move this far to the nearest free wall (Gotlandsgatan's wc: 243 mm). */
const MOVE_GAP_MM = 400;

type Ok = (w: PlanWall, i: number, h: FixtureOnWall) => boolean;

/** Nobody walks through less: a "door" this narrow is a misreading (Treor: 338 mm, right behind the toilet). */
const MIN_DOORWAY_MM = 500;

/** A door, a sliding door or a passage on the wall overlaps the fixture's span along it. A window does not count. */
function inDoorway(h: FixtureOnWall, w: PlanWall, openings: PlanOpening[]): boolean {
  const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
  const from = h.distanceFromWallStart, to = from + h.width;
  return openings.some((o) => {
    if (o.kind === 'window' || o.widthMm < MIN_DOORWAY_MM) return false;
    const c = o.t * L;
    return Math.min(to, c + o.widthMm / 2) - Math.max(from, c - o.widthMm / 2) > 0;
  });
}

function hostAlong(
  f: Fixture,
  walls: PlanWall[],
  axis: { x: number; y: number },
  width: number,
  depth: number,
  { ok = () => true, maxGap = MAX_GAP_MM, maxOverlap = MAX_OVERLAP_MM, flush = false }: { ok?: Ok; maxGap?: number; maxOverlap?: number; flush?: boolean } = {},
): { host: FixtureOnWall | null; gap: number } {
  let best: FixtureOnWall | null = null;
  let bestGap = Infinity;
  walls.forEach((w, wallIndex) => {
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    if (L < 1) return;
    const ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
    if (Math.abs(ux * axis.y - uy * axis.x) > PARALLEL) return;
    const along = (f.x - w.x1) * ux + (f.y - w.y1) * uy;
    const perp = (f.x - w.x1) * -uy + (f.y - w.y1) * ux;
    const gap = Math.abs(perp) - depth / 2 - w.thicknessMm / 2;
    if (gap > maxGap || gap < -maxOverlap) return;
    const overlap = Math.min(along + width / 2, L) - Math.max(along - width / 2, 0);
    if (overlap < width / 2) return;
    if (Math.abs(gap) >= bestGap) return;
    const host: FixtureOnWall = {
      wallIndex,
      distanceFromWallStart: along - width / 2,
      // Moved to the wall: its back on the face, on the side it stood.
      perpendicularOffset: flush || gap < -MAX_OVERLAP_MM || gap > MAX_GAP_MM ? (perp >= 0 ? w.thicknessMm / 2 : -w.thicknessMm / 2 - depth) : perp - depth / 2,
      width,
      depth,
      rotationDeg: (Math.atan2(uy, ux) * 180) / Math.PI,
    };
    if (!ok(w, wallIndex, host)) return;
    bestGap = Math.abs(gap);
    best = host;
  });
  return { host: best, gap: bestGap };
}

/**
 * Architects draw a switch a hand off the wall and an outlet stacked beside
 * it, up to ~450 mm out (Jossi, measured): the nearest wall face within that,
 * at any angle (façades are slanted), is the host. An outlet's dome bulges
 * into the room, so its wall is the one behind it. The symbol lands on that
 * face, in the same wall-relative form a hand-placed outlet has.
 */
const EL_REACH_MM = 450;

export function elHost(
  p: { x: number; y: number },
  facing: { x: number; y: number } | undefined,
  width: number,
  depth: number,
  walls: PlanWall[],
): FixtureOnWall | null {
  let best: FixtureOnWall | null = null;
  let bestGap = Infinity;
  walls.forEach((w, wallIndex) => {
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    if (L < 1) return;
    const ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
    const along = (p.x - w.x1) * ux + (p.y - w.y1) * uy;
    if (along < -width / 2 || along > L + width / 2) return;
    const perp = (p.x - w.x1) * -uy + (p.y - w.y1) * ux;
    const gap = Math.abs(perp) - w.thicknessMm / 2;
    if (gap > EL_REACH_MM || gap < -w.thicknessMm) return;
    // The wall behind an outlet: the dome faces away from it.
    if (facing && (-uy * facing.x + ux * facing.y) * Math.sign(perp || 1) < 0.3) return;
    if (gap >= bestGap) return;
    bestGap = gap;
    const side = Math.sign(perp || 1);
    const centre = side * (w.thicknessMm / 2 + depth / 2);
    best = {
      wallIndex,
      distanceFromWallStart: Math.max(0, Math.min(L - width, along - width / 2)),
      perpendicularOffset: centre - depth / 2,
      width,
      depth,
      rotationDeg: (Math.atan2(uy, ux) * 180) / Math.PI,
    };
  });
  // A dome drawn the other way round (or read so) still belongs on its nearest wall.
  return best ?? (facing ? elHost(p, undefined, width, depth, walls) : null);
}
