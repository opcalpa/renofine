/**
 * How things stand in a home, as rules the import follows (Carl 16 dec: "regler som vi kan anta är korrekta i 8-9 fall
 * av 10"). A reading gives a box; the rules say how that sort of thing stands.
 *
 * Each rule carries its evidence: how many of the things on real drawings stand that way, counted by eye
 * (docs/placeringsregler.md). One that held for nearly all acts by itself, the rest ask or are not here at all.
 *
 *   1. A toilet has its back to a wall, and its back is a short side (32 of 32). Read with its tank missing it stands
 *      off the wall; it goes to it.
 *   2. Things in a row have their backs to the wall the row runs along (36 of 37 rows): a square wardrobe has no long side to
 *      go by, its neighbours do.
 *   3. What is set in a counter has the counter's back (38 of 38 sinks and hobs).
 *
 * Pure: boxes, kinds and walls in, one host (or none) per box out.
 */
import type { Fixture } from './fixtureShapes.ts';
import type { FixtureKind } from './fixtures.ts';
import type { PlanOpening, PlanWall } from './planWalls.ts';
import { againstWallOn, hostWall, type Back, type FixtureOnWall } from './fixtureWall.ts';

/** Things that stand side by side in a row along a wall. */
const IN_ROW: ReadonlySet<FixtureKind> = new Set(['wardrobe', 'kitchen_unit', 'kitchen_sink', 'stove', 'appliance']);
/** Closer than this two boxes stand side by side. */
const BESIDE_MM = 120;
/** Boxes this near each other across the line stand in one line. */
const IN_LINE_MM = 60;
/** A box this near square has no long side to tell its back by. */
const SQUARE = 1.25;
/** A toilet's bowl alone is nearly round: under this its longer side does not say which way it points. */
const ROUND_BOWL = 1.1;
/** How far off the wall a toilet read without its tank may stand (measured: up to 330 mm). */
const TOILET_REACH_MM = 450;
/** How far off its wall a row, or a long unit, may be read (Treor: 170 mm, the wall drawn thick and read thin). */
const ROW_REACH_MM = 300;
/** From this a unit or a wardrobe is long: its back is the long side, whatever round it has in it (a sink's bowl). */
const LONG = 2;

const overlap1 = (a: number, aw: number, b: number, bw: number) => Math.min(a + aw / 2, b + bw / 2) - Math.max(a - aw / 2, b - bw / 2);

/** Side by side along x or along y, with their fronts in line; null when they are not. */
function beside(a: Fixture, b: Fixture): 'x' | 'y' | null {
  const ox = overlap1(a.x, a.w, b.x, b.w), oy = overlap1(a.y, a.h, b.y, b.h);
  if (oy > 0.6 * Math.max(a.h, b.h) && ox > -BESIDE_MM && ox < 0.3 * Math.min(a.w, b.w)) return 'x';
  if (ox > 0.6 * Math.max(a.w, b.w) && oy > -BESIDE_MM && oy < 0.3 * Math.min(a.h, b.h)) return 'y';
  return null;
}

/** The boxes that stand in a row with `i`, along one axis; itself alone when there is none. */
function rowOf(i: number, boxes: Fixture[], takes: (j: number) => boolean, axis: 'x' | 'y'): number[] {
  const row = [i];
  for (let at = 0; at < row.length; at++) {
    boxes.forEach((b, j) => {
      if (!row.includes(j) && takes(j) && b.room === boxes[i].room && beside(boxes[row[at]], b) === axis) row.push(j);
    });
  }
  return row;
}

/** A square box alone, with others of its sort further along the same line (a thin wall between): their axis is its own. */
function inLineWith(i: number, boxes: Fixture[], kinds: FixtureKind[]): Back[] | null {
  const f = boxes[i];
  const same = (a: number, b: number) => Math.abs(a - b) < IN_LINE_MM;
  const peers = boxes.filter((b, j) => j !== i && kinds[j] === kinds[i] && b.room === f.room);
  const x = peers.filter((b) => same(b.y, f.y) && same(b.h, f.h)).length, y = peers.filter((b) => same(b.x, f.x) && same(b.w, f.w)).length;
  return x === y ? null : [x > y ? 'x' : 'y'];
}

/** Which way the wall a thing stands on runs. */
const runs = (h: FixtureOnWall): Back => (Math.abs(Math.cos((h.rotationDeg * Math.PI) / 180)) > 0.7 ? 'x' : 'y');

export function hostFixtures(
  fixtures: Fixture[],
  kinds: FixtureKind[],
  walls: PlanWall[],
  openings: PlanOpening[] = [],
): (FixtureOnWall | null)[] {
  const hosts = fixtures.map((f) => (f.part ? null : hostWall(f, walls, openings)));

  /** Whether a neighbour in the row has a wall of its own that way, and this one shares it but for a door read there. */
  const besideOnWall = (i: number, axis: Back) => {
    const behind = againstWallOn(fixtures[i], walls, [], [axis], ROW_REACH_MM);
    return !!behind && rowOf(i, fixtures, (j) => IN_ROW.has(kinds[j]), axis).some(
      (j) => j !== i && againstWallOn(fixtures[j], walls, openings, [axis], ROW_REACH_MM)?.wallIndex === behind.wallIndex,
    );
  };

  fixtures.forEach((f, i) => {
    if (f.part) return;
    if (kinds[i] === 'toilet') {
      const backs: Back[] = Math.max(f.w, f.h) < ROUND_BOWL * Math.min(f.w, f.h) ? ['x', 'y'] : [f.w > f.h ? 'y' : 'x'];
      hosts[i] = againstWallOn(f, walls, openings, backs, TOILET_REACH_MM, true) ?? hosts[i];
      return;
    }
    if (!IN_ROW.has(kinds[i])) return;
    const rows = (['x', 'y'] as const).map((axis) => ({ axis, row: rowOf(i, fixtures, (j) => IN_ROW.has(kinds[j]), axis) }));
    const longest = rows[0].row.length >= rows[1].row.length ? rows[0] : rows[1];
    const shape = Math.max(f.w, f.h) / Math.min(f.w, f.h);
    const square = shape < SQUARE;
    if (longest.row.length > 1) {
      // With no wall free that way it waits for its neighbours' wall below, never turned to another one.
      const along = hosts[i] && runs(hosts[i]!) === longest.axis;
      hosts[i] = againstWallOn(f, walls, openings, [longest.axis], ROW_REACH_MM) ?? (along || !besideOnWall(i, longest.axis) ? hosts[i] : null);
    } else if (shape >= LONG) {
      const back: Back = f.w > f.h ? 'x' : 'y';
      const sideways = hosts[i] && hosts[i]!.width < hosts[i]!.depth;
      hosts[i] = againstWallOn(f, walls, openings, [back], ROW_REACH_MM) ?? (sideways ? null : hosts[i]);
    } else if (square && !hosts[i]) hosts[i] = againstWallOn(f, walls, openings, inLineWith(i, fixtures, kinds) ?? ['x', 'y']);
  });

  // A door read behind the middle of a row is the misreading, not the row (Treor: a door behind the hob): the thing
  // stands with its neighbours, and "Se över ritningen" asks about the door.
  fixtures.forEach((f, i) => {
    if (hosts[i] || f.part || !IN_ROW.has(kinds[i])) return;
    for (const axis of ['x', 'y'] as const) {
      const row = rowOf(i, fixtures, (j) => IN_ROW.has(kinds[j]), axis).filter((j) => j !== i);
      const h = againstWallOn(f, walls, [], [axis], ROW_REACH_MM);
      if (h && row.some((j) => hosts[j]?.wallIndex === h.wallIndex)) {
        hosts[i] = h;
        return;
      }
    }
  });

  // Set in a counter: its back is the counter's.
  fixtures.forEach((f, i) => {
    if (kinds[i] !== 'kitchen_sink' && kinds[i] !== 'stove') return;
    const under = fixtures.findIndex((u, j) => kinds[j] === 'kitchen_unit' && hosts[j] && Math.abs(f.x - u.x) < u.w / 2 && Math.abs(f.y - u.y) < u.h / 2);
    if (under < 0) return;
    hosts[i] = againstWallOn(f, walls, openings, [runs(hosts[under]!)], ROW_REACH_MM) ?? hosts[i];
  });
  return hosts;
}
