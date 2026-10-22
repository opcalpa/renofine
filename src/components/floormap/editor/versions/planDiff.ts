/**
 * What changed between two states of a plan (BACKLOG plan-versions-and-revision-clouds): the
 * architect's revision cloud asks "what is new, moved, changed or gone since the drawing the
 * builder has?". Pure: two lists of shapes in, one change per part out.
 *
 * Parts are matched by id, which every edit keeps (a moved wall is the same row). A part is
 * - added: only in `after`; removed: only in `before`;
 * - moved: only its place differs (coordinates, turn, spot on the wall);
 * - changed: anything else it is (size, door swing, floor, name, phase…).
 * What only the view decides (selected, hidden, locked, stacking) is never a change, and neither
 * is an underlay picture.
 *
 * A room's outline follows its walls (rooms live inside their walls), so a room whose ONLY change
 * is its outline, next to a wall that changed, is that wall's change and gets no cloud of its own.
 */

import type { FloorMapShape } from '../../types';
import { shapeBounds, type Bounds } from '../geometry/bounds';
import { doorLeaf, openingPlacement, wallFrame } from '../geometry/openingGeometry';

export type ChangeKind = 'added' | 'moved' | 'changed' | 'removed';
export type PartKind = 'wall' | 'door' | 'window' | 'opening' | 'object' | 'room' | 'other';

export interface PlanChange {
  id: string;
  part: PartKind;
  change: ChangeKind;
  /** The part as it was (missing when added). */
  before?: FloorMapShape;
  /** The part as it is (missing when removed). */
  after?: FloorMapShape;
}

/** Fields that only say how the plan is viewed right now. */
const VIEW_ONLY = new Set(['selected', 'hidden', 'locked', 'zIndex', 'updatedAt', 'createdAt']);
/** Fields that only say where a part is, or follow from where it is (a room's area). */
const PLACE = new Set(['coordinates', 'rotation', 'positionOnWall', 'wallRelative', 'area']);
/** The same inside metadata: an object's spot, a wall's length, a room's area. */
const META_PLACE = new Set(['rotation', 'placementX', 'placementY', 'lengthMM', 'areaMM', 'perimeterMM']);
/** Bookkeeping inside metadata: where an import drew it, not what it is. */
const META_BOOKKEEPING = new Set(['drawnAs', 'origin']);

const round = (n: number) => Math.round(n * 1000) / 1000;

/** JSON with sorted keys and rounded numbers, so 0.1 + 0.2 equals 0.3 and key order never counts. */
function stable(value: unknown): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(round(value)) : 'null';
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
}

function split(shape: FloorMapShape): { place: string; rest: string } {
  const place: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(shape)) {
    if (VIEW_ONLY.has(key) || value === undefined) continue;
    // A wall's opening is placed by its spot on the wall; its coordinates are a copy drawn from the wall.
    if (key === 'coordinates' && shape.type === 'opening' && shape.parentWallId) continue;
    if (PLACE.has(key)) place[key] = value;
    else if (key === 'metadata' && value && typeof value === 'object') {
      const meta: Record<string, unknown> = {};
      const metaPlace: Record<string, unknown> = {};
      for (const [mk, mv] of Object.entries(value as Record<string, unknown>)) {
        if (META_BOOKKEEPING.has(mk)) continue;
        if (META_PLACE.has(mk)) metaPlace[mk] = mv;
        else meta[mk] = mv;
      }
      // An empty metadata is the same as none.
      if (Object.keys(meta).length) rest.metadata = meta;
      if (Object.keys(metaPlace).length) place.metadata = metaPlace;
    } else rest[key] = value;
  }
  return { place: stable(place), rest: stable(rest) };
}

export function partKind(shape: FloorMapShape): PartKind {
  if (shape.type === 'wall') return 'wall';
  if (shape.type === 'room') return 'room';
  if (shape.type === 'opening') {
    const k = shape.openingKind;
    if (k === 'door' || k === 'balcony_door' || k === 'sliding') return 'door';
    if (k === 'window') return 'window';
    return 'opening';
  }
  if (shape.type === 'door' || shape.type === 'door_line' || shape.type === 'sliding_door_line') return 'door';
  if (shape.type === 'window_line') return 'window';
  if (shape.metadata?.isUnifiedObject || shape.type === 'symbol') return 'object';
  return 'other';
}

/** Underlay pictures and leftovers of the drawing tools are not parts of the drawing. */
const counts = (s: FloorMapShape) => s.type !== 'image';

/** Where a part sits on its plan, in world units; an opening is found on its wall. */
export function partBounds(shape: FloorMapShape, shapes: readonly FloorMapShape[]): Bounds | null {
  if (shape.type === 'opening') {
    const wall = shapes.find((s) => s.id === shape.parentWallId);
    const placed = wall ? openingPlacement(shape, wall) : null;
    if (!placed) return null;
    // A door's leaf swings its own width into the room on its opening side.
    const pts = [...placed.rect];
    if (shape.openingKind === 'door' || shape.openingKind === 'balcony_door') {
      const swingSide = shape.metadata?.swingSide as 'left' | 'right' | undefined;
      const { leafEnd, hinge } = doorLeaf(placed, shape.openingDirection, swingSide);
      const off = { x: leafEnd.x - hinge.x, y: leafEnd.y - hinge.y };
      pts.push(leafEnd, { x: placed.edgeStart.x + off.x, y: placed.edgeStart.y + off.y }, { x: placed.edgeEnd.x + off.x, y: placed.edgeEnd.y + off.y });
    }
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
  }
  if (shape.type === 'wall') {
    const f = wallFrame(shape);
    if (!f) return shapeBounds(shape);
    const h = f.halfThickness;
    const xs = [f.a.x + f.n.x * h, f.a.x - f.n.x * h, f.b.x + f.n.x * h, f.b.x - f.n.x * h];
    const ys = [f.a.y + f.n.y * h, f.a.y - f.n.y * h, f.b.y + f.n.y * h, f.b.y - f.n.y * h];
    return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
  }
  return shapeBounds(shape);
}

type Line = { x1: number; y1: number; x2: number; y2: number };
const lineOf = (s: FloorMapShape) => s.coordinates as Line;

/** A wall that stayed on its own line and only got longer or shorter. */
function stretchedOnly(c: PlanChange): boolean {
  const a = lineOf(c.before!);
  const b = lineOf(c.after!);
  const la = Math.hypot(a.x2 - a.x1, a.y2 - a.y1);
  if (!la) return false;
  const ux = (a.x2 - a.x1) / la;
  const uy = (a.y2 - a.y1) / la;
  // Both new ends lie on the old wall's line (within a tenth of a world unit, about a millimetre).
  const off = (x: number, y: number) => Math.abs((x - a.x1) * uy - (y - a.y1) * ux);
  return off(b.x1, b.y1) < 0.1 && off(b.x2, b.y2) < 0.1;
}

function sharesEnd(w: FloorMapShape, other: FloorMapShape): boolean {
  if (w.type !== 'wall' || other.type !== 'wall') return false;
  const p = lineOf(w);
  const q = lineOf(other);
  const ends = [[p.x1, p.y1], [p.x2, p.y2]];
  const others = [[q.x1, q.y1], [q.x2, q.y2]];
  return ends.some(([x, y]) => others.some(([u, v]) => Math.hypot(x - u, y - v) < 1));
}

/** An opening whose middle is where it was, on the same wall. */
function sameSpot(b: FloorMapShape, a: FloorMapShape, before: readonly FloorMapShape[], after: readonly FloorMapShape[]): boolean {
  if (b.parentWallId !== a.parentWallId) return false;
  const wb = before.find((s) => s.id === b.parentWallId);
  const wa = after.find((s) => s.id === a.parentWallId);
  const pb = wb && openingPlacement(b, wb);
  const pa = wa && openingPlacement(a, wa);
  return !!pb && !!pa && Math.hypot(pb.center.x - pa.center.x, pb.center.y - pa.center.y) < 0.1;
}

const touches = (a: Bounds, b: Bounds, slack: number) =>
  a.minX - slack <= b.maxX && b.minX - slack <= a.maxX && a.minY - slack <= b.maxY && b.minY - slack <= a.maxY;

/** Every part that is new, moved, changed or gone between `before` and `after`. */
export function planDiff(before: readonly FloorMapShape[], after: readonly FloorMapShape[]): PlanChange[] {
  const was = new Map(before.filter(counts).map((s) => [s.id, s]));
  const now = new Map(after.filter(counts).map((s) => [s.id, s]));
  const changes: PlanChange[] = [];
  const outlineOnly: PlanChange[] = [];

  for (const [id, a] of now) {
    const b = was.get(id);
    if (!b) {
      changes.push({ id, part: partKind(a), change: 'added', after: a });
      continue;
    }
    const x = split(b);
    const y = split(a);
    if (x.rest !== y.rest) changes.push({ id, part: partKind(a), change: 'changed', before: b, after: a });
    else if (x.place !== y.place) {
      const c: PlanChange = { id, part: partKind(a), change: 'moved', before: b, after: a };
      if (c.part === 'room') outlineOnly.push(c);
      else changes.push(c);
    }
  }
  for (const [id, b] of was) if (!now.has(id)) changes.push({ id, part: partKind(b), change: 'removed', before: b });

  // Drag one wall and its neighbours stretch to stay joined, and a door in a neighbour keeps its
  // spot while its share of the wall changes. Those follow the wall the user moved: no own change.
  const followers = new Set<string>();
  const moved = changes.filter((c) => c.part === 'wall' && !(c.change === 'moved' && stretchedOnly(c)));
  for (const c of changes) {
    if (c.part === 'wall' && c.change === 'moved' && stretchedOnly(c)) {
      const joined = moved.some((m) => [m.before, m.after].some((w) => w && sharesEnd(c.after!, w)));
      if (joined) followers.add(c.id);
      else c.change = 'changed';
    }
    if (c.change === 'moved' && c.before?.type === 'opening' && c.after?.type === 'opening' && sameSpot(c.before, c.after, before, after)) followers.add(c.id);
  }
  const kept = changes.filter((c) => !followers.has(c.id));
  changes.length = 0;
  changes.push(...kept);

  // A room reshaped only because a wall beside it moved is that wall's change.
  const wallBoxes = changes
    .filter((c) => c.part === 'wall')
    .flatMap((c) => [c.before && partBounds(c.before, before), c.after && partBounds(c.after, after)])
    .filter((b): b is Bounds => !!b);
  for (const room of outlineOnly) {
    const boxes = [partBounds(room.before!, before), partBounds(room.after!, after)].filter((b): b is Bounds => !!b);
    const followsAWall = boxes.some((rb) => wallBoxes.some((wb) => touches(rb, wb, 1)));
    if (!followsAWall) changes.push(room);
  }
  return changes;
}

export interface ChangeCount {
  part: PartKind;
  change: ChangeKind;
  count: number;
}

const PART_ORDER: PartKind[] = ['wall', 'door', 'window', 'opening', 'object', 'room', 'other'];
const CHANGE_ORDER: ChangeKind[] = ['added', 'moved', 'changed', 'removed'];

/** The changes counted per kind of part and kind of change, in drawing order (walls first). */
export function countChanges(changes: readonly PlanChange[]): ChangeCount[] {
  const out: ChangeCount[] = [];
  for (const change of CHANGE_ORDER) {
    for (const part of PART_ORDER) {
      const count = changes.filter((c) => c.part === part && c.change === change).length;
      if (count > 0) out.push({ part, change, count });
    }
  }
  return out;
}
