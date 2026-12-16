/**
 * Se över ritningen (BACKLOG plan-review-after-tool-updates-2026-10-21): what the
 * planner can now do better on a plan drawn before it grew, as a list the person
 * goes through. Nothing here changes the plan: each finding says what is wrong in
 * everyday words and, when there is one, carries the change that rights it, which
 * the row applies through the executor as one Ångra step.
 *
 * Every delivery that changes how saved plans are read adds ONE kind here, in the
 * same commit: that is how "nytt sedan sist" is kept.
 *
 * Kinds, in the order of what carries most:
 * 1. corner  — two wall ends that do not meet but lie within 250 mm where the two
 *              walls' lines cross (an L: the grid leaves 200 mm when one is drawn
 *              a step short), or an end within 150 mm of another wall's side (that
 *              may be a door-less opening on purpose: "a gap without a threshold
 *              line is one floor"). Rooms, lengths, the wall view, 3D and quantities are
 *              all read from the joints, so this is the only thing that can force a
 *              redraw. Includes ends closer than the 30 mm the walls are drawn
 *              joined at: they look closed, but a room cannot follow them.
 *              Covers card kind 5 too: a length written on the centre line because
 *              the ends do not meet is the same open corner, with the same fix.
 *    double  — two loose ends of walls running side by side within reach: two walls
 *              drawn for one? When they overlap along their length, Rätta makes
 *              them one (the longer stays, what hung on the other moves onto it:
 *              Väggmodellen, Carl 27 okt); end to end a little aside is a jog, shown.
 *              Two walls on one line whose bodies overlap along their length are made
 *              one whatever their ends are joined to (a piece drawn across a door, F605).
 *    inline  — walls in a row on one line, joined end to end, same thickness,
 *              height, phase and finish: one wall drawn in pieces (an import splits
 *              at every stem). ONE row for all of them (six on a three-room PDF);
 *              Rätta makes each row one wall, a stem at a joint becomes a T.
 *    overlap — two rooms whose floors lie on top of each other by more than 0,2 m²
 *              (an imported pocket that leaked past a wall the reader missed, a
 *              room shaped by hand past its neighbour). The floor area counts the
 *              shared part once meanwhile (planAreas). Rätta lets the room shaped by
 *              hand follow its walls when walls close round it, else cuts the shared
 *              part off it (never a new room on top). Two rooms that both follow
 *              walls are only shown.
 *    slant   — walls a degree or two off the plan's own square (a read picture leaves
 *              5 px on 300, Cowork F612). ONE row; Rätta turns each about its middle
 *              onto the square, its corners and the walls standing on it following.
 *    stub    — a wall shorter than 400 mm with one end free and nothing on it: a
 *              piece the import left (the 134 mm stump in Furusundsgatan's bathroom,
 *              Cowork F605). Rätta takes it away; a return beside a door is Låt vara.
 *    underlay— the picture or PDF under the plan still shows once its rooms are
 *              read: its own texts lie over the room names (Cowork F610). Rätta hides
 *              it; Lager shows it again.
 * 4. plinth  — floor cabinets nobody chose a plinth for (no `plinthMM`, no
 *              `legsMM`): drawn on the standard 150, which may not be the kitchen.
 *              Every cabinet placed since 21 okt is given `plinthMM` when placed,
 *              so only rows drawn before are listed. Shown; the choice is in Utseende.
 *    lifted  — imported floor units standing in the air, the gap drawn under them
 *              (Jossi's 80 mm) left empty: no worktop over them, no cut-out for the
 *              sink (Carl's kitchen 7 dec). Rätta stands them on the floor, the gap
 *              their plinth, so the worktop's top stays where it was.
 * Not here, on purpose:
 * 2. a room inside a closed loop that does not follow it: opening a plan already
 *    binds it (executor settleLoadedRooms), and Rätta on a corner lets the
 *    reconciler bind the rooms the corner closes, so the list could never show one
 *    (measured 21 okt: 0 on every plan once opened).
 * 3. guessed wall thickness: the import does not flag a guess yet.
 * 6. square corners on own objects: comes with rounded-corners-on-polygons step 2.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import type { ShapeUpdateParams } from '../core/commands';
import { mmToWorld, worldToMm } from '../core/units';
import { getObjectDef } from '../objects/objectModel';
import { objectSize } from '../objects/objectSize';
import { plinthIsChoice } from '../../objectLibrary/grammar/rules';
import { onFloor } from '../../elevation/elevationImport';
import { wallFitFindings } from './wallFitFindings';
import { openingAboveWallFindings } from './openingAboveWallFindings';
import { counterFindings } from './counterFindings';
import { objectInDoorwayFindings } from './objectInDoorwayFindings';
import { entranceFindings } from './entranceFindings';
import { cutAway, roomOverlaps } from '../../utils/roomOverlaps';
import { getWallGraph } from '../geometry/wallGraph';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { isManualRoom } from '../geometry/roomGaps';
import { mergeConflict, whyNotMergeable } from '../geometry/wallMerge';
import { slantedWalls } from '../geometry/wallStraighten';
import { isBoundary } from '../../utils/wallKind';

type Point = { x: number; y: number };

export type FindingKind = 'thick' | 'corner' | 'overlap' | 'double' | 'inline' | 'joint' | 'gap' | 'slant' | 'stub' | 'underlay' | 'plinth' | 'lifted' | 'wallFit' | 'photos' | 'openingAboveWall' | 'entrance' | 'objectInDoorway' | 'noCounter';

type FindingText = { key: string; fallback: string; vars?: Record<string, string | number> };

export interface Finding {
  /** Stable across reloads (kind + the shapes it is about): what a dismissal remembers. */
  id: string;
  kind: FindingKind;
  /** What Visa frames and selects. */
  shapeIds: string[];
  /** The line the row shows: an i18n key, its Swedish fallback and its values. */
  text: { key: string; fallback: string; vars?: Record<string, string | number> };
  /** The change Rätta makes, as one shapes.update (or one wall.merge); none = only shown. */
  fix?: {
    label: string;
    changes: ShapeUpdateParams[];
    merge?: { ids: [string, string]; asideMm?: number; thicknessMM?: number; heightMM?: number };
    /** Every pair of walls in a row, merged until none is left (inlinePairs). */
    mergeInline?: boolean;
    /** Every slanted wall turned onto the plan's square, until none is left (slantedWalls). */
    straighten?: boolean;
    /** Shapes Rätta puts in, made when it is pressed (a base unit under a hob). */
    add?: (shapes: FloorMapShape[]) => FloorMapShape[];
    /** Shapes Rätta takes away (a stub left by the import). */
    remove?: string[];
  };
  /** Gap in mm, for a corner. */
  mm?: number;
  /** The room Rätta makes follow its walls, for an overlap. */
  roomId?: string;
  /** Instead of Rätta: Lägg in foton (rooms without floor and paint). */
  addPhotos?: boolean;
  /**
   * Instead of one Rätta: several answers, each its own button and its own Ångra step (a door taller than its wall:
   * Gör till öppning · Ta bort dörren · Höj väggen). `done` is what the toast says after.
   */
  choices?: { text: FindingText; done: FindingText; fix: NonNullable<Finding['fix']> }[];
  /** What the Rätta button says when it can say exactly what it does ("Gör den 180 mm"). */
  fixText?: { key: string; fallback: string; vars?: Record<string, string | number> };
}

/** Ends further apart than this are a passage or a niche, not a slip. */
export const REVIEW_CORNER_MM = 150;
/** Two ends whose walls' lines cross (an L) may lie this far apart and still be a slip. */
export const REVIEW_L_CORNER_MM = 250;
/** The weld the walls are drawn joined at (wallGraph WALL_WELD_MM): closer looks closed. */
const LOOKS_CLOSED_MM = 30;
/** Room detection joins ends this close only (wallGraph JUNCTION_MERGE_EPS / commands JUNCTION_EPSILON). */
const JOINED_WORLD = 0.5;
/** An end this close to a wall's centre line is a T (wallGraph T_JOIN_EPS). */
const T_WORLD = 1;
/** Two lines this close to parallel have no corner between them. */
/** A wall continuing another this far off its line still runs straight on. */
const STRAIGHT_ON_MM = 10;
/** Two walls side by side overlapping this far along are one wall drawn twice, not a jog. */
const DOUBLE_OVERLAP_MM = 200;
const PARALLEL_SIN = Math.sin((5 * Math.PI) / 180);

type End = { wall: FloorMapShape; end: 'start' | 'end'; at: Point; dir: Point };

const onPlan = (s: FloorMapShape, planId: string | null) => !planId || !s.planId || s.planId === planId;
const lineOf = (w: FloorMapShape) => w.coordinates as LineCoordinates;
const isLineWall = (s: FloorMapShape) => s.type === 'wall' && typeof (s.coordinates as LineCoordinates | undefined)?.x1 === 'number';
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function project(p: Point, a: Point, b: Point): { d: number; at: Point; t: number } {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L2 = dx * dx + dy * dy || 1;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2;
  const tc = Math.max(0, Math.min(1, t));
  const at = { x: a.x + dx * tc, y: a.y + dy * tc };
  return { d: dist(p, at), at, t };
}

/** Where segments a1-a2 and b1-b2 cross, if they do. */
function segmentsCross(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const d = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = d(b1, b2, a1), d2 = d(b1, b2, a2), d3 = d(a1, a2, b1), d4 = d(a1, a2, b2);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Where the lines through p (along u) and q (along v) meet; null when about parallel. */
function lineMeet(p: Point, u: Point, q: Point, v: Point): Point | null {
  const det = u.x * v.y - u.y * v.x;
  if (Math.abs(det) < PARALLEL_SIN) return null;
  const s = ((q.x - p.x) * v.y - (q.y - p.y) * v.x) / det;
  return { x: p.x + u.x * s, y: p.y + u.y * s };
}

function endsOf(wall: FloorMapShape): End[] {
  const c = lineOf(wall);
  const a = { x: c.x1, y: c.y1 }, b = { x: c.x2, y: c.y2 };
  const L = dist(a, b);
  if (L <= JOINED_WORLD) return [];
  const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
  return [
    { wall, end: 'start', at: a, dir: { x: -u.x, y: -u.y } },
    { wall, end: 'end', at: b, dir: u },
  ];
}

const moveEnd = (w: FloorMapShape, end: 'start' | 'end', to: Point): ShapeUpdateParams => {
  const c = lineOf(w);
  return { id: w.id, updates: { coordinates: end === 'start' ? { ...c, x1: to.x, y1: to.y } : { ...c, x2: to.x, y2: to.y } } };
};

/** An end that room detection sees as joined: on another end, on a wall's centre line, or crossing a wall. */
function isJoined(e: End, walls: FloorMapShape[]): boolean {
  const own = lineOf(e.wall);
  for (const o of walls) {
    if (o.id === e.wall.id) continue;
    const c = lineOf(o);
    const a = { x: c.x1, y: c.y1 }, b = { x: c.x2, y: c.y2 };
    if (dist(e.at, a) < JOINED_WORLD || dist(e.at, b) < JOINED_WORLD) return true;
    const hit = project(e.at, a, b);
    if (hit.t > 0 && hit.t < 1 && hit.d < T_WORLD) return true;
    // Drawn past the other wall: the loop closes at the crossing, the stub is pruned.
    if (segmentsCross({ x: own.x1, y: own.y1 }, { x: own.x2, y: own.y2 }, a, b) && hit.d <= mmToWorld(REVIEW_CORNER_MM)) return true;
  }
  return false;
}

/**
 * Two loose ends made one corner, each moved along its own wall to where the walls' lines
 * cross; a wall running straight on is grown to the other end. Never sideways: two
 * parallel walls side by side are no corner, and null says so.
 */
function meetEnds(e: End, f: End): ShapeUpdateParams[] | null {
  const reach = mmToWorld(REVIEW_L_CORNER_MM);
  const corner = lineMeet(e.at, e.dir, f.at, f.dir);
  if (corner) {
    if (dist(corner, e.at) > 2 * reach || dist(corner, f.at) > 2 * reach) return null;
    return [
      ...(dist(corner, e.at) >= JOINED_WORLD / 2 ? [moveEnd(e.wall, e.end, corner)] : []),
      ...(dist(corner, f.at) >= JOINED_WORLD / 2 ? [moveEnd(f.wall, f.end, corner)] : []),
    ];
  }
  const ahead = (f.at.x - e.at.x) * e.dir.x + (f.at.y - e.at.y) * e.dir.y;
  const aside = Math.abs((f.at.x - e.at.x) * e.dir.y - (f.at.y - e.at.y) * e.dir.x);
  const facing = e.dir.x * f.dir.x + e.dir.y * f.dir.y < 0;
  return facing && ahead > 0 && aside <= mmToWorld(STRAIGHT_ON_MM) ? [moveEnd(e.wall, e.end, f.at)] : null;
}

/** The change that makes a loose end meet the nearest thing within reach, and the gap's width. */
function closeCorner(e: End, loose: End[], walls: FloorMapShape[]): { changes: ShapeUpdateParams[]; mm: number; others: string[]; toWall: boolean } | null {
  const reach = mmToWorld(REVIEW_CORNER_MM);
  const lReach = mmToWorld(REVIEW_L_CORNER_MM);
  let best: { gap: number; changes: ShapeUpdateParams[]; others: string[]; toWall: boolean } | null = null;

  // Another loose end: the two walls meet where their lines cross, each end moved along its own wall.
  // Where the lines cross (an L) the slip may be 250 mm; straight on, 150.
  for (const f of loose) {
    if (f.wall.id === e.wall.id) continue;
    const gap = dist(e.at, f.at);
    const crossing = !!lineMeet(e.at, e.dir, f.at, f.dir);
    if (gap > (crossing ? lReach : reach) || (best && gap >= best.gap)) continue;
    const changes = meetEnds(e, f);
    if (!changes) continue;
    best = { gap, changes, others: [f.wall.id], toWall: false };
  }

  // A wall's side: the end runs on along its own wall to that wall's centre line.
  for (const o of walls) {
    if (o.id === e.wall.id) continue;
    const c = lineOf(o);
    const a = { x: c.x1, y: c.y1 }, b = { x: c.x2, y: c.y2 };
    const hit = project(e.at, a, b);
    if (hit.t <= 0 || hit.t >= 1) continue; // near its end: the pair above
    const gap = Math.max(0, hit.d - mmToWorld((o.thicknessMM ?? 100) / 2));
    if (gap > reach || (best && gap >= best.gap)) continue;
    const ab = { x: (b.x - a.x) / (dist(a, b) || 1), y: (b.y - a.y) / (dist(a, b) || 1) };
    // Only straight on: an end pulled sideways would turn its wall.
    const to = lineMeet(e.at, e.dir, a, ab);
    const onIt = to && project(to, a, b);
    if (!to || !onIt || onIt.t <= 0 || onIt.t >= 1 || dist(to, e.at) > 2 * reach) continue;
    // Ahead only: back along its own wall is the wall it stands on, and the wall would shrink to nothing.
    if ((to.x - e.at.x) * e.dir.x + (to.y - e.at.y) * e.dir.y <= 0) continue;
    best = { gap, changes: [moveEnd(e.wall, e.end, to)], others: [o.id], toWall: true };
  }

  return best && { changes: best.changes, mm: Math.round(worldToMm(best.gap)), others: best.others, toWall: best.toWall };
}

function cornerFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const walls = shapes.filter((s) => isLineWall(s) && onPlan(s, planId));
  const loose = walls.flatMap(endsOf).filter((e) => !isJoined(e, walls));
  const out: Finding[] = [];
  const seen = new Set<string>();
  for (const e of loose) {
    const near = closeCorner(e, loose, walls);
    if (!near || near.changes.length === 0) continue;
    const ids = [e.wall.id, ...near.others];
    const id = `corner:${[...ids].sort().join('+')}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const looksClosed = near.mm <= LOOKS_CLOSED_MM;
    const text = looksClosed
      ? { key: 'planReview.cornerHidden', fallback: 'Ett hörn ser slutet ut men väggarna når inte riktigt varandra ({{mm}} mm), så rummet kan inte följa dem. Rätta sluter hörnet. Blir det ett rum får du namnge det.' }
      : near.toWall
        ? { key: 'planReview.cornerToWall', fallback: 'En vägg slutar {{mm}} mm före väggen bredvid. Rätta drar fram den till väggen. Blir det ett rum får du namnge det.' }
        : { key: 'planReview.corner', fallback: 'Två väggar möts nästan i ett hörn, {{mm}} mm glapp. Rätta sluter hörnet. Blir det ett rum får du namnge det.' };
    out.push({
      id,
      kind: 'corner',
      shapeIds: ids,
      mm: near.mm,
      text: { ...text, vars: { mm: near.mm.toLocaleString('sv-SE') } },
      fix: { label: 'Slut hörnet', changes: near.changes },
    });
  }
  return out.sort((a, b) => (b.mm ?? 0) - (a.mm ?? 0));
}

/** Two walls side by side: an end of each, parallel, overlapping or end to end, within reach. */
function doubleFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const walls = shapes.filter((s) => isLineWall(s) && onPlan(s, planId));
  const loose = walls.flatMap(endsOf).filter((e) => !isJoined(e, walls));
  const reach = mmToWorld(REVIEW_CORNER_MM);
  const out: Finding[] = [];
  const seen = new Set<string>();
  for (const e of loose) {
    for (const f of loose) {
      if (f.wall.id === e.wall.id || dist(e.at, f.at) > reach) continue;
      // Parallel, and not one continuing the other straight on (that is a corner finding).
      if (lineMeet(e.at, e.dir, f.at, f.dir) || meetEnds(e, f)) continue;
      const aside = Math.abs((f.at.x - e.at.x) * e.dir.y - (f.at.y - e.at.y) * e.dir.x);
      if (aside < mmToWorld(STRAIGHT_ON_MM)) continue;
      const ids = [e.wall.id, f.wall.id].sort();
      const id = `double:${ids.join('+')}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const gap = Math.round(worldToMm(aside));
      const sameWall = alongOverlap(e.wall, f.wall) >= mmToWorld(DOUBLE_OVERLAP_MM) && !whyNotMergeable(e.wall, f.wall, REVIEW_CORNER_MM);
      out.push({
        id,
        kind: 'double',
        shapeIds: ids,
        mm: gap,
        text: sameWall
          ? {
              key: 'planReview.doubleMerge',
              fallback: 'Två väggar ligger sida vid sida, {{mm}} mm isär. Samma vägg ritad två gånger? Rätta gör dem till en: den längre blir kvar och dörrar och fönster flyttar över.',
              vars: { mm: gap.toLocaleString('sv-SE') },
            }
          : {
              key: 'planReview.double',
              fallback: 'Två väggar ligger sida vid sida, {{mm}} mm isär. Dubbla väggar? Är det samma vägg ritad två gånger kan du ta bort den ena.',
              vars: { mm: gap.toLocaleString('sv-SE') },
            },
        ...(sameWall ? { fix: { label: 'Slå ihop väggar', changes: [], merge: { ids: [ids[0], ids[1]] as [string, string], asideMm: REVIEW_CORNER_MM } } } : {}),
      });
    }
  }
  return [...out, ...onTopFindings(walls, seen)];
}

/**
 * Two walls on one line whose bodies overlap along their length, whatever their ends are
 * joined to: a piece of wall drawn over another (Treor: 690 mm of wall across a door the
 * picture shows open, Cowork F605). No two walls can stand there, so Rätta makes them one.
 */
function onTopFindings(walls: FloorMapShape[], seen: Set<string>): Finding[] {
  const out: Finding[] = [];
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      const a = walls[i], b = walls[j];
      const ids = [a.id, b.id].sort();
      const id = `double:${ids.join('+')}`;
      if (seen.has(id)) continue;
      const along = alongOverlap(a, b);
      if (along < mmToWorld(DOUBLE_OVERLAP_MM) || whyNotMergeable(a, b, REVIEW_CORNER_MM)) continue;
      const bodies = mmToWorld(((a.thicknessMM ?? 100) + (b.thicknessMM ?? 100)) / 2);
      if (besideAt(a, b) >= bodies) continue;
      seen.add(id);
      const mm = Math.round(worldToMm(along) / 10) * 10;
      out.push({
        id,
        kind: 'double',
        shapeIds: ids,
        mm,
        text: {
          key: 'planReview.doubleOnTop',
          fallback: 'Två väggar ligger på varandra, {{mm}} mm. En dörr eller öppning där syns inte. Rätta gör dem till en: den längre blir kvar och dörrar och fönster flyttar över.',
          vars: { mm: mm.toLocaleString('sv-SE') },
        },
        fix: { label: 'Slå ihop väggar', changes: [], merge: { ids: [ids[0], ids[1]] as [string, string], asideMm: REVIEW_CORNER_MM } },
      });
    }
  }
  return out;
}

/** How far b lies beside a's line, in the middle of the stretch they share. */
function besideAt(a: FloorMapShape, b: FloorMapShape): number {
  const c = lineOf(a), d = lineOf(b);
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1;
  const u = { x: (c.x2 - c.x1) / L, y: (c.y2 - c.y1) / L };
  const t = (p: Point) => (p.x - c.x1) * u.x + (p.y - c.y1) * u.y;
  const off = (p: Point) => (p.x - c.x1) * -u.y + (p.y - c.y1) * u.x;
  const p1 = { x: d.x1, y: d.y1 }, p2 = { x: d.x2, y: d.y2 };
  const t1 = t(p1), t2 = t(p2);
  const mid = (Math.max(0, Math.min(t1, t2)) + Math.min(L, Math.max(t1, t2))) / 2;
  const k = t2 === t1 ? 0 : (mid - t1) / (t2 - t1);
  return Math.abs(off(p1) + (off(p2) - off(p1)) * k);
}

/** How far two walls run beside each other along the first one's line. */
function alongOverlap(a: FloorMapShape, b: FloorMapShape): number {
  const c = lineOf(a), d = lineOf(b);
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1;
  const u = { x: (c.x2 - c.x1) / L, y: (c.y2 - c.y1) / L };
  const t = (p: Point) => (p.x - c.x1) * u.x + (p.y - c.y1) * u.y;
  const t1 = t({ x: d.x1, y: d.y1 }), t2 = t({ x: d.x2, y: d.y2 });
  return Math.min(L, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2));
}

/** Two walls in a row on one line, end on end; `alike` = also the same thickness and height. */
function rowPairs(shapes: FloorMapShape[], planId: string | null, alike: boolean): [FloorMapShape, FloorMapShape][] {
  const walls = shapes.filter((s) => isLineWall(s) && onPlan(s, planId) && !s.hidden && !s.locked);
  const out: [FloorMapShape, FloorMapShape][] = [];
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      const a = walls[i], b = walls[j];
      const touch = endsOf(a).some((e) => endsOf(b).some((f) => dist(e.at, f.at) < JOINED_WORLD));
      if (!touch || whyNotMergeable(a, b, STRAIGHT_ON_MM)) continue;
      // Cut by hand (Dela väggen här): two walls because you said so, never offered back as one.
      if (a.metadata?.cutByHand && b.metadata?.cutByHand) continue;
      const conflict = mergeConflict(a, b);
      if (!!(conflict.thickness || conflict.height) === alike) continue;
      out.push([a, b]);
    }
  }
  return out;
}

/** Two walls in a row on one line, end on end, alike in all but length: one wall drawn as two. */
export function inlinePairs(shapes: FloorMapShape[], planId: string | null): [string, string][] {
  return rowPairs(shapes, planId, true).map(([a, b]) => [a.id, b.id]);
}

const wallLength = (w: FloorMapShape) => {
  const c = lineOf(w);
  return Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
};

/**
 * Two walls in a row on one line that differ in thickness or height (Carl 27 nov: "vägg 5 och 6" were one side
 * of the room, split where a wall meets it as a T, read 100 and 150 mm). Maybe one wall read twice, maybe a real
 * change: a row per pair to confirm, never part of Rätta alla. Rätta makes them one as the longer one is.
 */
function jointFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  return rowPairs(shapes, planId, false).map(([a, b]) => {
    const [longer, shorter] = wallLength(a) >= wallLength(b) ? [a, b] : [b, a];
    const thickness = longer.thicknessMM ?? 100;
    const height = longer.heightMM ?? 2400;
    const sameThickness = thickness === (shorter.thicknessMM ?? 100);
    const mm = (n: number) => n.toLocaleString('sv-SE');
    return {
      id: `joint:${[a.id, b.id].sort().join('+')}`,
      kind: 'joint' as const,
      shapeIds: [longer.id, shorter.id],
      text: sameThickness
        ? {
            key: 'planReview.jointHeight',
            fallback: 'Två väggar i samma linje är olika höga, {{a}} och {{b}} mm. Samma vägg? Rätta gör dem till en, {{keep}} mm hög som den längre. Är höjden olika på riktigt: Låt vara.',
            vars: { a: mm(shorter.heightMM ?? 2400), b: mm(height), keep: mm(height) },
          }
        : {
            key: 'planReview.joint',
            fallback: 'Två väggar i samma linje är olika tjocka, {{a}} och {{b}} mm. Samma vägg? Rätta gör dem till en, {{keep}} mm tjock som den längre. Är tjockleken olika på riktigt: Låt vara.',
            vars: { a: mm(shorter.thicknessMM ?? 100), b: mm(thickness), keep: mm(thickness) },
          },
      fix: { label: 'Gör till en vägg', changes: [], merge: { ids: [longer.id, shorter.id], asideMm: STRAIGHT_ON_MM, thicknessMM: thickness, heightMM: height } },
    };
  });
}

/** ONE row for every wall drawn in pieces: an import makes many, and a row each would bury the rest. */
function inlineFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const pairs = inlinePairs(shapes, planId);
  if (pairs.length === 0) return [];
  return [
    {
      id: 'inline',
      kind: 'inline',
      shapeIds: [...new Set(pairs.flat())],
      mm: pairs.length,
      text: {
        key: 'planReview.inline',
        fallback: 'Väggar ritade i bitar på samma linje ({{count}} skarvar). Rätta gör varje rad till en hel vägg, så den markeras, flyttas och kaklas i ett. Dörrar och fönster stannar där de är.',
        vars: { count: pairs.length },
      },
      fix: { label: 'Slå ihop väggar i rad', changes: [], mergeInline: true },
    },
  ];
}

/** ONE row for every wall a little off the plan's square: an import tilts many by the same pixel. */
function slantFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const walls = shapes.filter((s) => isLineWall(s) && onPlan(s, planId) && !s.hidden && !s.locked);
  // A room boundary is a line, not a wall: one drawn across a corner on a slant is meant (blind review 27 okt).
  const slanted = slantedWalls(walls).filter((w) => !isBoundary(walls.find((x) => x.id === w.id)!));
  if (slanted.length === 0) return [];
  const most = Math.max(...slanted.map((w) => Math.abs(w.deg)));
  return [
    {
      // The walls are in the id: Låt vara (or a Rätta that had to leave them) is for these walls, not for the next.
      id: `slant:${slanted.map((w) => w.id).sort().join('+')}`,
      kind: 'slant',
      shapeIds: slanted.map((w) => w.id),
      mm: slanted.length,
      text: {
        key: 'planReview.slant',
        fallback: '{{count}} väggar står lite snett, upp till {{deg}}°. Rätta ställer dem raka, och hörnen och väggarna som möter dem följer med.',
        vars: { count: slanted.length, deg: most.toLocaleString('sv-SE', { maximumFractionDigits: 1 }) },
      },
      fix: { label: 'Räta väggarna', changes: [], straighten: true },
    },
  ];
}

/** An invisible boundary shorter than a door, between two walls: a piece of wall the import did not see. */
const GAP_MM = 600;

/**
 * Invisible boundaries the import laid to close a room where a piece of wall was missing (Carl 27 nov, Rum 5:
 * 240 and 350 mm). They make the wall ends count as joined, so no corner row ever asked. ONE row for the plan
 * (Carl: keep the workspace clean); Rätta draws the pieces that run straight on from a wall they touch. A jog or a
 * slant is only shown: which wall should grow is not the plan's to say.
 */
function gapFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const lines = shapes.filter((s) => isLineWall(s) && onPlan(s, planId) && !s.hidden);
  const walls = lines.filter((w) => !isBoundary(w));
  const touching = (p: Point) =>
    walls.filter((o) => {
      const c = lineOf(o);
      const a = { x: c.x1, y: c.y1 }, b = { x: c.x2, y: c.y2 };
      return dist(p, a) < JOINED_WORLD || dist(p, b) < JOINED_WORLD || project(p, a, b).d < T_WORLD;
    });
  const gaps: FloorMapShape[] = [];
  const mm: number[] = [];
  const fixes: ShapeUpdateParams[] = [];
  for (const g of lines) {
    if (!isBoundary(g)) continue;
    const c = lineOf(g);
    const a = { x: c.x1, y: c.y1 }, b = { x: c.x2, y: c.y2 };
    const L = dist(a, b);
    if (L < JOINED_WORLD || worldToMm(L) >= GAP_MM) continue;
    const atA = touching(a), atB = touching(b);
    if (!atA.length || !atB.length) continue;
    // Straight on: a wall the boundary touches runs along the boundary's own line.
    const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    const along = (o: FloorMapShape) => {
      const d = lineOf(o);
      const lv = Math.hypot(d.x2 - d.x1, d.y2 - d.y1) || 1;
      return Math.abs(u.x * (d.y2 - d.y1) - u.y * (d.x2 - d.x1)) / lv < PARALLEL_SIN;
    };
    // Laid over a wall (Carl's plan has two): no gap, and Rätta would draw the wall twice.
    if (atA.some((o) => atB.includes(o) && along(o))) continue;
    gaps.push(g);
    mm.push(Math.round(worldToMm(L)));
    // Drawn along the boundary, as thin and low as the thinner wall it continues, or else the thinner it meets
    // (Carl 27 nov: a slant or a jog by the door is a gap too, and wants its Rätta).
    const inLine = [...atA, ...atB].filter(along);
    const from = inLine.length ? inLine : [...atA, ...atB];
    const thicknessMM = Math.min(...from.map((o) => o.thicknessMM ?? 100));
    const heightMM = Math.min(...from.map((o) => o.heightMM ?? 2400));
    fixes.push({ id: g.id, updates: { thicknessMM, heightMM, metadata: { ...g.metadata, wallKind: undefined } } });
  }
  if (!gaps.length) return [];
  const span = Math.min(...mm) === Math.max(...mm) ? `${mm[0]}` : `${Math.min(...mm)}–${Math.max(...mm)}`;
  return [
    {
      id: `gap:${gaps.map((g) => g.id).sort().join('+')}`,
      kind: 'gap',
      shapeIds: gaps.map((g) => g.id),
      mm: gaps.length,
      text: {
        key: 'planReview.gap',
        fallback: 'Väggarna har {{count}} glapp, {{mm}} mm, som importen stängde med osynliga gränser. Rätta ritar väggbitarna där gränserna går.',
        vars: { count: gaps.length, mm: span },
      },
      fix: { label: 'Rita väggbitarna', changes: fixes },
    },
  ];
}

/** Shorter than this, with one end free, is a piece left over rather than a wall. */
const STUB_MM = 400;

/** A short wall with one end free and nothing hung on it: a stub the import left. */
function stubFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const walls = shapes.filter((s) => isLineWall(s) && onPlan(s, planId) && !s.hidden && !s.locked);
  const hosts = new Set(shapes.filter((s) => s.type !== 'wall').flatMap((s) => [s.parentWallId, s.attachedToWall, s.wallRelative?.wallId]).filter((h): h is string => !!h));
  const out: Finding[] = [];
  for (const w of walls) {
    if (isBoundary(w) || hosts.has(w.id)) continue;
    const ends = endsOf(w);
    if (ends.length !== 2) continue;
    const Lmm = worldToMm(dist(ends[0].at, ends[1].at));
    if (Lmm >= STUB_MM) continue;
    const joined = ends.filter((e) => isJoined(e, walls)).length;
    if (joined !== 1) continue;
    const mm = Math.round(Lmm);
    out.push({
      id: `stub:${w.id}`,
      kind: 'stub',
      shapeIds: [w.id],
      mm,
      text: {
        key: 'planReview.stub',
        fallback: 'En kort väggbit, {{mm}} mm, sticker ut och slutar i ingenting. En rest från importen? Rätta tar bort den. Är det ett anslag vid en dörr: Låt vara.',
        vars: { mm: mm.toLocaleString('sv-SE') },
      },
      fix: { label: 'Ta bort väggbiten', changes: [], remove: [w.id] },
    });
  }
  return out;
}

/** The drawing under the plan, still shown once the plan has rooms of its own: its texts lie over theirs. */
function underlayFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const shown = shapes.filter((s) => s.type === 'image' && onPlan(s, planId) && !s.hidden && s.shapeViewMode !== 'elevation');
  const named = shapes.some((s) => s.type === 'room' && onPlan(s, planId) && !!s.name?.trim());
  if (!shown.length || !named) return [];
  return [
    {
      id: 'underlay',
      kind: 'underlay',
      shapeIds: shown.map((s) => s.id),
      text: {
        key: 'planReview.underlay',
        fallback: 'Bilden under planen syns fortfarande, och dess texter ligger över rumsnamnen. Rätta döljer bilden. Du får fram den igen under Lager, Ritningar under planen.',
      },
      fix: { label: 'Dölj bilden under planen', changes: shown.map((s) => ({ id: s.id, updates: { hidden: true } })) },
    },
  ];
}

/**
 * Named rooms with neither floor nor wall paint: photos fill them in (Lägg in, beslut 26 nov § 3). A reminder in
 * the list that is already there, never a number on Renaida; it goes when fewer than three rooms lack surfaces.
 */
function photosFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const bare = shapes.filter(
    (s) => s.type === 'room' && onPlan(s, planId) && !s.hidden && !!s.name?.trim() && !s.surfaceLabel && !s.wallSurfaceColor && s.metadata?.outdoor !== true,
  );
  // A home drawn or imported, not one room on a fresh sheet: a new room without a floor is not a fault.
  if (bare.length < 3) return [];
  return [
    {
      id: 'photos',
      kind: 'photos',
      shapeIds: bare.map((s) => s.id),
      text: {
        key: 'planReview.photos',
        fallback: '{{count}} rum saknar golv och färg. Lägg in foton av dem, så fylls de i.',
        vars: { count: bare.length },
      },
      addPhotos: true,
    },
  ];
}

const m2Text = (m2: number) => m2.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Rooms lying on top of each other: the one shaped by hand is offered back to its walls, or its overlap cut away. */
function overlapFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const rooms = shapes.filter((s) => s.type === 'room' && onPlan(s, planId) && !s.metadata?.detached && !s.hidden);
  const pairs = roomOverlaps(rooms);
  if (pairs.length === 0) return [];
  const faces = getWallGraph(shapes, planId).faces;
  return pairs.map(({ a, b, m2 }) => {
    const manual = [a, b].filter(isManualRoom).sort((x, y) => (y.area ?? 0) - (x.area ?? 0))[0];
    const other = manual === a ? b : a;
    const names = { a: a.name?.trim() || 'Ett rum', b: b.name?.trim() || 'ett rum', m2: m2Text(m2) };
    const ids = [a.id, b.id];
    const base = { id: `overlap:${[...ids].sort().join('+')}`, kind: 'overlap' as const, shapeIds: ids };
    const onlyShown = {
      ...base,
      text: {
        key: 'planReview.overlap',
        fallback: '{{a}} och {{b}} ligger på varandra, {{m2}} m². Golvytan räknar det en gång. Flytta ett hörn så att de inte delar golv.',
        vars: names,
      },
    };
    if (!manual) return onlyShown;
    const label = manual.name?.trim() || 'Rummet';
    // Walls closing round the room: it can follow them, the way every room should. Offered only when it will work
    // (blind review 22 okt: Rätta promised it on a room with no walls and nothing happened).
    const pts = (manual.coordinates as { points?: Point[] }).points ?? [];
    const mid = pts.length ? { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length } : null;
    if (mid && faces.some((f) => pointInPolygon(mid, f.points))) {
      return {
        ...base,
        roomId: manual.id,
        text: {
          key: 'planReview.overlapManual',
          fallback: '{{a}} och {{b}} ligger på varandra, {{m2}} m². {{manual}} har en egen form som går utanför sina väggar. Rätta låter golvytan följa väggarna igen.',
          vars: { ...names, manual: label },
        },
        fix: {
          label: 'Låt golvytan följa väggarna',
          changes: [{ id: manual.id, updates: { metadata: { ...manual.metadata, manualShape: undefined, boundToWalls: true } } }],
        },
      };
    }
    // No walls to follow: the part over the other room is cut off the room shaped by hand, never a new room on top
    // (blind review 22 okt: Dela rum left "Rum 3" lying over the kitchen).
    const cut = cutAway(manual, [other]);
    if (!cut) return onlyShown;
    return {
      ...base,
      roomId: manual.id,
      text: {
        key: 'planReview.overlapCut',
        fallback: '{{a}} och {{b}} ligger på varandra, {{m2}} m². {{manual}} har en egen form och inga väggar runt sig. Rätta klipper bort delen över {{other}}, så blir {{manual}} {{left}} m².',
        vars: { ...names, manual: label, other: other.name?.trim() || 'det andra rummet', left: m2Text(cut.m2) },
      },
      fix: {
        label: 'Klipp bort det som ligger över rummet bredvid',
        changes: [{ id: manual.id, updates: { coordinates: { ...(manual.coordinates as object), points: cut.points }, area: Math.round(cut.m2 * 100) / 100 } }],
      },
    };
  });
}

/** Floor cabinets nobody chose a plinth for, one finding per wall they stand along (or per free unit). */
function plinthFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const groups = new Map<string, string[]>();
  for (const s of shapes) {
    if (!s.metadata?.isUnifiedObject || !onPlan(s, planId) || s.hidden) continue;
    if (typeof s.metadata.plinthMM === 'number' || typeof s.metadata.legsMM === 'number') continue;
    const size = objectSize(s);
    if (!plinthIsChoice(getObjectDef(s)?.grammar, size?.height ?? 0, size?.bottom ?? 0)) continue;
    const key = s.wallRelative?.wallId ?? s.id;
    groups.set(key, [...(groups.get(key) ?? []), s.id]);
  }
  return [...groups].map(([key, ids]) => ({
    id: `plinth:${key}`,
    kind: 'plinth' as const,
    shapeIds: ids,
    text: {
      key: 'planReview.plinth',
      fallback: '{{count}} skåp står på en sockel som ingen har valt, 15 cm. Stämmer det inte: välj sockel eller ben under Utseende.',
      vars: { count: ids.length },
    },
  }));
}

/**
 * Imported floor units standing a little above the floor (`elevationBottom` 1–120, the plinth's gap drawn
 * empty): one finding per wall. Only the import's (`source` vector-pdf…): a unit someone lifted by hand is
 * lifted on purpose.
 */
function liftedFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const groups = new Map<string, { ids: string[]; changes: ShapeUpdateParams[]; gap: number }>();
  for (const s of shapes) {
    if (!s.metadata?.isUnifiedObject || !onPlan(s, planId) || s.hidden) continue;
    if (!String(s.metadata.source ?? '').startsWith('vector-pdf')) continue;
    const size = objectSize(s);
    if (!size?.height || !plinthIsChoice(getObjectDef(s)?.grammar, size.height, 0)) continue;
    const floor = onFloor(size.bottom ?? 0, size.height);
    if (!floor) continue;
    const key = s.wallRelative?.wallId ?? s.id;
    const g = groups.get(key) ?? { ids: [], changes: [], gap: 0 };
    g.ids.push(s.id);
    g.gap = Math.max(g.gap, floor.plinthMM);
    g.changes.push({
      id: s.id,
      updates: {
        metadata: { ...s.metadata, elevationBottom: 0, elevationHeight: floor.heightMM, plinthMM: floor.plinthMM },
        ...(s.wallRelative ? { wallRelative: { ...s.wallRelative, elevationBottom: 0, height: floor.heightMM } } : {}),
      },
    });
    groups.set(key, g);
  }
  return [...groups].map(([key, g]) => ({
    id: `lifted:${key}`,
    kind: 'lifted' as const,
    shapeIds: g.ids,
    text: {
      key: 'planReview.lifted',
      fallback: '{{count}} skåp svävar {{mm}} mm över golvet, så de får ingen bänkskiva. Rätta ställer dem på golvet med en sockel på {{mm}} mm. Bänkskivan hamnar på samma höjd.',
      vars: { count: g.ids.length, mm: g.gap },
    },
    fix: { label: 'Ställ skåpen på golvet', changes: g.changes },
    fixText: { key: 'planReview.liftedFix', fallback: 'Ställ dem på golvet' },
  }));
}

/** Thicker than any wall in a home: a table, a hatch or a misread line, never a wall someone meant. */
export const THICK_WALL_MM = 600;
/** What a too thick wall is offered as when nothing round it says better: a common outer wall. */
const THICK_FALLBACK_MM = 180;

/**
 * A wall thicker than THICK_WALL_MM is asked about first: it is seen at once and nothing else on the plan
 * explains it (UX-rond 4 dec: a title block read as a wall 1 040 mm thick had no row at all). The fix
 * gives it the thickness most outer walls on the plan have.
 */
function thickFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const walls = shapes.filter((s) => isLineWall(s) && onPlan(s, planId) && !s.hidden && !s.locked);
  const thick = walls.filter((w) => (w.thicknessMM ?? 0) > THICK_WALL_MM);
  if (!thick.length) return [];
  const counts = new Map<number, number>();
  for (const w of walls) {
    const mm = Math.round((w.thicknessMM ?? 0) / 10) * 10;
    if (mm >= 150 && mm <= 400) counts.set(mm, (counts.get(mm) ?? 0) + 1);
  }
  const usual = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? THICK_FALLBACK_MM;
  return thick.map((w) => ({
    id: `thick:${w.id}`,
    kind: 'thick' as const,
    shapeIds: [w.id],
    mm: w.thicknessMM,
    text: {
      key: 'planReview.thick',
      fallback: 'En vägg blev {{mm}} mm tjock. Stämmer det?',
      vars: { mm: Math.round(w.thicknessMM ?? 0).toLocaleString('sv-SE') },
    },
    fix: { label: 'Ändra väggtjocklek', changes: [{ id: w.id, updates: { thicknessMM: usual } }] },
    fixText: { key: 'planReview.thickFix', fallback: 'Gör den {{mm}} mm', vars: { mm: usual } },
  }));
}

/** What the plan can be made better at, in the order the row lists it. Dismissed ids are left out. */
export function planReview(shapes: FloorMapShape[], planId: string | null, dismissed: readonly string[] = []): Finding[] {
  const gone = new Set(dismissed);
  return [
    ...thickFindings(shapes, planId),
    ...cornerFindings(shapes, planId),
    ...overlapFindings(shapes, planId),
    ...doubleFindings(shapes, planId),
    ...inlineFindings(shapes, planId),
    ...jointFindings(shapes, planId),
    ...gapFindings(shapes, planId),
    ...slantFindings(shapes, planId),
    ...stubFindings(shapes, planId),
    ...underlayFindings(shapes, planId),
    ...plinthFindings(shapes, planId),
    ...liftedFindings(shapes, planId),
    ...wallFitFindings(shapes, planId),
    ...openingAboveWallFindings(shapes, planId),
    ...objectInDoorwayFindings(shapes, planId),
    ...counterFindings(shapes, planId),
    ...entranceFindings(shapes, planId),
    ...photosFindings(shapes, planId),
  ].filter(
    (f) => !gone.has(f.id)
  );
}

/**
 * The kinds "Rätta alla" takes: fixes that only tidy what the import left (a corner left open, a wall drawn in
 * pieces, a stub, the drawing still over the names), never a judgement about the home (avskalningen kort 4).
 * Askew walls joined them 6 dec (straightening that changes a room is undone). Double walls, overlapping rooms and
 * plinths stay one by one.
 */
export const FIX_ALL_KINDS: readonly FindingKind[] = ['corner', 'inline', 'stub', 'underlay', 'slant'];

/**
 * The small sure things (UX-rond 4 dec, Carl accepted the sketch 6 dec): an import tidies them itself, and the
 * list gathers them in one row instead of opening with millimetres. Askew walls are in since then; a straightening
 * that would change a room's shape is undone and left as drawn. Everything else is a question, one at a time.
 */
export const SMALL_KINDS: readonly FindingKind[] = FIX_ALL_KINDS;
