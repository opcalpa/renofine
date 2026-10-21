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
 * 1. corner  — two wall ends (or an end and a wall's side) that do not meet but lie
 *              within 150 mm. Rooms, lengths, the wall view, 3D and quantities are
 *              all read from the joints, so this is the only thing that can force a
 *              redraw. Includes ends closer than the 30 mm the walls are drawn
 *              joined at: they look closed, but a room cannot follow them.
 *              Covers card kind 5 too: a length written on the centre line because
 *              the ends do not meet is the same open corner, with the same fix.
 * 4. plinth  — floor cabinets on the standard plinth nobody chose.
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
import { roomAt } from '../geometry/objectRooms';
import { getObjectDef, isUnifiedObjectShape, objectElevationMM, objectHeightMM, objectPlacement } from '../objects/objectModel';
import { plinthIsChoice, PLINTH_MM } from '../../objectLibrary/grammar/rules';

type Point = { x: number; y: number };

export type FindingKind = 'corner' | 'plinth';

export interface Finding {
  /** Stable across reloads (kind + the shapes it is about): what a dismissal remembers. */
  id: string;
  kind: FindingKind;
  /** What Visa frames and selects. */
  shapeIds: string[];
  /** The line the row shows: an i18n key, its Swedish fallback and its values. */
  text: { key: string; fallback: string; vars?: Record<string, string | number> };
  /** The change Rätta makes, as one shapes.update; none = only shown. */
  fix?: { label: string; changes: ShapeUpdateParams[] };
  /** Gap in mm, for a corner. */
  mm?: number;
}

/** Ends further apart than this are a passage or a niche, not a slip. */
export const REVIEW_CORNER_MM = 150;
/** The weld the walls are drawn joined at (wallGraph WALL_WELD_MM): closer looks closed. */
const LOOKS_CLOSED_MM = 30;
/** Room detection joins ends this close only (wallGraph JUNCTION_MERGE_EPS / commands JUNCTION_EPSILON). */
const JOINED_WORLD = 0.5;
/** An end this close to a wall's centre line is a T (wallGraph T_JOIN_EPS). */
const T_WORLD = 1;
/** Two lines this close to parallel have no corner between them. */
/** A wall continuing another this far off its line still runs straight on. */
const STRAIGHT_ON_MM = 10;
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
  const reach = mmToWorld(REVIEW_CORNER_MM);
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
  let best: { gap: number; changes: ShapeUpdateParams[]; others: string[]; toWall: boolean } | null = null;

  // Another loose end: the two walls meet where their lines cross, each end moved along its own wall.
  for (const f of loose) {
    if (f.wall.id === e.wall.id) continue;
    const gap = dist(e.at, f.at);
    if (gap > reach || (best && gap >= best.gap)) continue;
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
      ? { key: 'planReview.cornerHidden', fallback: 'Ett hörn ser slutet ut men väggarna når inte riktigt varandra ({{mm}} mm), så rummet kan inte följa dem. Rätta sluter hörnet.' }
      : near.toWall
        ? { key: 'planReview.cornerToWall', fallback: 'En vägg slutar {{mm}} mm före väggen bredvid. Rätta drar fram den till väggen.' }
        : { key: 'planReview.corner', fallback: 'Två väggar möts nästan i ett hörn, {{mm}} mm glapp. Rätta sluter hörnet.' };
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

/** Floor cabinets standing on the standard plinth because none was chosen, per room. */
function plinthFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const rooms = shapes.filter((s) => s.type === 'room' && onPlan(s, planId) && !s.metadata?.detached);
  const byRoom = new Map<string, { name: string; ids: string[] }>();
  for (const s of shapes) {
    if (!onPlan(s, planId) || !isUnifiedObjectShape(s) || typeof s.metadata?.plinthMM === 'number') continue;
    const def = getObjectDef(s);
    if (!def || !plinthIsChoice(def.grammar, objectHeightMM(s) ?? 0, objectElevationMM(s) ?? 0)) continue;
    const room = roomAt(objectPlacement(s).center, rooms);
    const key = room?.id ?? '';
    const group = byRoom.get(key) ?? { name: room?.name?.trim() ?? '', ids: [] };
    group.ids.push(s.id);
    byRoom.set(key, group);
  }
  return [...byRoom.entries()].map(([roomId, g]) => ({
    id: `plinth:${roomId || 'none'}`,
    kind: 'plinth' as const,
    shapeIds: g.ids,
    text: g.name
      ? { key: 'planReview.plinthNamed', fallback: 'Skåpen i {{name}} står på standardsockel, {{mm}} mm. Har ni en annan höjd, välj den under Utseende.', vars: { name: g.name, mm: PLINTH_MM } }
      : { key: 'planReview.plinth', fallback: 'Skåpen står på standardsockel, {{mm}} mm. Har ni en annan höjd, välj den under Utseende.', vars: { mm: PLINTH_MM } },
  }));
}

/** What the plan can be made better at, in the order the row lists it. Dismissed ids are left out. */
export function planReview(shapes: FloorMapShape[], planId: string | null, dismissed: readonly string[] = []): Finding[] {
  const gone = new Set(dismissed);
  return [...cornerFindings(shapes, planId), ...plinthFindings(shapes, planId)].filter(
    (f) => !gone.has(f.id)
  );
}

/** The kinds "Rätta alla" takes: those whose fix only joins what the drawing meant to join. */
export const FIX_ALL_KINDS: readonly FindingKind[] = ['corner'];
