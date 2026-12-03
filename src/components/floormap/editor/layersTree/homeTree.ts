/**
 * Lager as the home's tree (BACKLOG layer-hierarchy-and-object-lineage-2026-10-22, beslut 1):
 * the plan's rooms, and under each room what belongs to it — Golv (its zones), Tak, Väggar (their
 * openings), Inredning, El, and the drawings that gave the room something. What stands in no room
 * is "Utanför rum". Objects hosted by another object (the flush plate on the WC, the lamp on the
 * mirror) sit under their host.
 *
 * Everything is derived from the shapes, never stored: which room an object is in is where it
 * stands (`roomAt`, the same rule the executor uses), which walls a room has is which walls lie
 * against it (`wallTouches`), so the tree cannot go stale.
 *
 * Pure: shapes in, nodes out. Text comes through `t`, so tests read the Swedish defaults.
 */

import type { FloorMapShape, FloorZone } from '../../types';
import { getObjectDef, isUnifiedObjectShape, objectPlacement } from '../objects/objectModel';
import { objectHostOf } from '../objects/objectHost';
import { isCeilingMounted } from '../objects/ceilingHost';
import { roomAt } from '../geometry/objectRooms';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { mmToWorld, worldToMm } from '../core/units';
import { planCategory } from '../planLayers';
import { isBoundary } from '../../utils/wallKind';
import { displayRoomName } from '../../utils/roomName';
import { importsOnPlan, type ImportOnPlan } from '../importMerge';
import { INNER_WINDOW_LABEL, isInnerWindow } from '../geometry/openingName';


export type T = (key: string, fallback: string, opts?: Record<string, unknown>) => string;

/** The Swedish defaults with their {{placeholders}} filled: what tests (and a missing key) read. */
export const plainT: T = (_key, fallback, opts) => fallback.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String(opts?.[k] ?? ''));

export type NodeKind =
  | 'room'
  | 'outside'
  | 'floor'
  | 'zone'
  | 'ceiling'
  | 'walls'
  | 'wall'
  | 'opening'
  | 'furnishing'
  | 'electrical'
  | 'object'
  | 'drawings'
  | 'drawing';

export type HiddenState = 'no' | 'some' | 'all';

export interface ZoneRef {
  roomShapeId: string;
  zoneId: string;
}

export interface HomeNode {
  /** A path: every ancestor's key is a prefix of it, split on '/'. */
  key: string;
  kind: NodeKind;
  label: string;
  /** A dim word after the label (the floor's material, a wall's length). */
  note?: string;
  /** The small number: how many things are under it. */
  count: number;
  /** The shape this row IS on the plan (a room, wall, opening, object). */
  shapeId?: string;
  /** The room the row belongs to (null under "Utanför rum"). */
  roomShapeId: string | null;
  roomName?: string;
  zoneId?: string;
  importId?: string;
  /** Objects whose `hidden` the row's eye switches. */
  hideIds: string[];
  /** Rooms whose floor the eye switches (metadata.floorHidden). */
  floorRoomIds: string[];
  /** Zones the eye switches. */
  zoneRefs: ZoneRef[];
  hidden: HiddenState;
  /** How many of its things are hidden (objects, the floor, zones). */
  hiddenN?: number;
  /** May be dragged within its parent to change the order (zones, loose furniture). */
  reorder?: boolean;
  /** May be dragged onto another room to move it there (a free-standing object). */
  movable?: boolean;
  children: HomeNode[];
}

type Point = { x: number; y: number };

const pointsOf = (s: FloorMapShape): Point[] => (s.coordinates as { points?: Point[] })?.points ?? [];

export const onPlan = (s: FloorMapShape, planId: string | null) =>
  (!planId || !s.planId || s.planId === planId) && s.shapeViewMode !== 'elevation';

export const isRealWall = (s: FloorMapShape) => s.type === 'wall' && !isBoundary(s);

export const isFloorHidden = (room: FloorMapShape) => room.metadata?.floorHidden === true;

export function roomLabel(room: FloorMapShape, t: T): string {
  const name = room.name?.trim();
  return name ? displayRoomName(name, t) : t('floormap.tree.unnamedRoom', 'Rum utan namn');
}

export function objectLabel(s: FloorMapShape, t: T): string {
  const def = getObjectDef(s);
  const typed = s.name?.trim() ?? '';
  if (def && (!typed || typed === def.name)) return t(def.nameKey, def.name);
  return typed || t('floormap.tree.object', 'Objekt');
}

const OPENING_LABELS: Record<string, [string, string]> = {
  door: ['floormap.tree.door', 'Dörr'],
  window: ['floormap.tree.window', 'Fönster'],
  balcony_door: ['floormap.tree.balconyDoor', 'Balkongdörr'],
  sliding: ['floormap.tree.slidingDoor', 'Skjutdörr'],
  passage: ['floormap.tree.passage', 'Öppning'],
  niche: ['floormap.tree.niche', 'Nisch'],
};

/** With the plan's shapes, a window between two rooms is named Innerfönster (dom 3 dec). */
export function openingLabel(s: FloorMapShape, t: T, shapes?: FloorMapShape[]): string {
  if (shapes && isInnerWindow(s, shapes)) return t(...INNER_WINDOW_LABEL);
  const [key, fallback] = OPENING_LABELS[s.openingKind ?? 'passage'] ?? OPENING_LABELS.passage;
  return t(key, fallback);
}

export function zoneLabel(zone: FloorZone, t: T): string {
  return zone.label?.trim() || zone.material?.trim() || t('floormap.tree.zone', 'Zon');
}

/** "3,2 m": a wall's length, to tell two walls towards the same room apart. */
export function wallLengthNote(wall: FloorMapShape): string | undefined {
  const c = wall.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number };
  if (typeof c.x1 !== 'number' || typeof c.x2 !== 'number') return undefined;
  const mm = worldToMm(Math.hypot(c.x2 - c.x1, (c.y2 ?? 0) - (c.y1 ?? 0)));
  return `${(mm / 1000).toFixed(1).replace('.', ',')} m`;
}

/** Rooms whose outline holds points just off the wall's face, on side `sign` (+1 / -1), with how many points each. */
function roomsOnSide(wall: FloorMapShape, rooms: FloorMapShape[], sign: number): Map<FloorMapShape, number> {
  const c = wall.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number };
  const hits = new Map<FloorMapShape, number>();
  if (typeof c.x1 !== 'number' || typeof c.x2 !== 'number' || typeof c.y1 !== 'number' || typeof c.y2 !== 'number') return hits;
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (!L) return hits;
  const ux = (c.x2 - c.x1) / L, uy = (c.y2 - c.y1) / L;
  const off = mmToWorld((wall.thicknessMM ?? 100) / 2 + 100) * sign;
  for (let i = 1; i < 10; i++) {
    const p = { x: c.x1 + ux * L * (i / 10) - uy * off, y: c.y1 + uy * L * (i / 10) + ux * off };
    for (const r of rooms) {
      const pts = pointsOf(r);
      if (pts.length >= 3 && pointInPolygon(p, pts)) hits.set(r, (hits.get(r) ?? 0) + 1);
    }
  }
  return hits;
}

/** Does the wall stand against the room: does the room hold points just off either of its faces? */
export function wallTouches(wall: FloorMapShape, room: FloorMapShape): boolean {
  return roomsOnSide(wall, [room], 1).size > 0 || roomsOnSide(wall, [room], -1).size > 0;
}

const most = (hits: Map<FloorMapShape, number>, skip?: FloorMapShape | null) =>
  [...hits.entries()].filter(([r]) => r.id !== skip?.id).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

/** "Vägg mot Badrum": the room on the other side of the wall from `fromRoom`, or "Yttervägg" when there is none. */
export function wallLabel(wall: FloorMapShape, fromRoom: FloorMapShape | null, shapes: FloorMapShape[], planId: string | null, t: T): string {
  const rooms = shapes.filter((s) => s.type === 'room' && onPlan(s, planId));
  const front = roomsOnSide(wall, rooms, 1);
  const back = roomsOnSide(wall, rooms, -1);
  let other: FloorMapShape | null;
  if (fromRoom) {
    // The room's side is where more of its outline lies; the wall faces the other side.
    const mine = (front.get(fromRoom) ?? 0) >= (back.get(fromRoom) ?? 0) ? 1 : -1;
    other = most(mine === 1 ? back : front, fromRoom);
  } else {
    other = most(front) ?? most(back);
  }
  if (other) return t('floormap.tree.wallTowards', 'Vägg mot {{room}}', { room: roomLabel(other, t) });
  return t('floormap.tree.outerWall', 'Yttervägg');
}

/** Which branch of a room an object lives in. */
export function objectBranch(s: FloorMapShape): 'electrical' | 'ceiling' | 'furnishing' {
  const cat = planCategory(s);
  if (cat === 'electrical' || cat === 'lighting') return 'electrical';
  if (isCeilingMounted(s)) return 'ceiling';
  return 'furnishing';
}

/** The room an object stands in: where it is, as the executor derives `roomId`. */
export function objectRoom(s: FloorMapShape, rooms: FloorMapShape[]): FloorMapShape | null {
  return roomAt(objectPlacement(s).center, rooms.filter((r) => !r.metadata?.detached));
}

/** Free-standing: not on a wall, not in or on another object. Only such a thing moves to another room by a drag. */
export const isFreeStanding = (s: FloorMapShape) => isUnifiedObjectShape(s) && !s.wallRelative?.wallId && !objectHostOf(s);

const hiddenOf = (flags: boolean[]): HiddenState => {
  if (flags.length === 0) return 'no';
  const n = flags.filter(Boolean).length;
  return n === 0 ? 'no' : n === flags.length ? 'all' : 'some';
};

function rollUp(node: HomeNode): HomeNode {
  const all = (n: HomeNode): { ids: string[]; floors: string[]; zones: ZoneRef[] } => {
    const kids = n.children.map(all);
    return {
      ids: [...n.hideIds, ...kids.flatMap((k) => k.ids)],
      floors: [...n.floorRoomIds, ...kids.flatMap((k) => k.floors)],
      zones: [...n.zoneRefs, ...kids.flatMap((k) => k.zones)],
    };
  };
  const { ids, floors, zones } = all(node);
  return { ...node, hideIds: [...new Set(ids)], floorRoomIds: [...new Set(floors)], zoneRefs: zones };
}

/** What each import gave one room: the room itself, its floor, zones in it, walls against it and what stands in it. */
export function importsInRoom(room: FloorMapShape, imports: ImportOnPlan[], shapes: FloorMapShape[], rooms: FloorMapShape[]): { imp: ImportOnPlan; shapeIds: string[]; zones: string[]; floor: boolean }[] {
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const out: { imp: ImportOnPlan; shapeIds: string[]; zones: string[]; floor: boolean }[] = [];
  for (const imp of imports) {
    const shapeIds = imp.shapeIds.filter((id) => {
      const s = byId.get(id);
      if (!s) return false;
      if (s.id === room.id) return true;
      if (isUnifiedObjectShape(s)) return objectRoom(s, rooms)?.id === room.id;
      if (s.type === 'wall') return !isBoundary(s) && wallTouches(s, room);
      if (s.type === 'opening') {
        const wall = s.parentWallId ? byId.get(s.parentWallId) : undefined;
        return !!wall && wallTouches(wall, room);
      }
      return false;
    });
    const zones = (room.floorZones ?? []).filter((z) => z.importId === imp.importId).map((z) => z.id);
    const floor = !!imp.floorRooms?.includes(room.id);
    if (shapeIds.length || zones.length || floor) out.push({ imp, shapeIds, zones, floor });
  }
  return out;
}

/** A drawing's file name without its extension: the row is narrow. */
export const bareName = (name: string | null, t: T) =>
  name ? name.replace(/\.(pdf|png|jpe?g|webp|heic|heif|gif)$/i, '') : t('floormap.imports.unnamed', 'ritningen');

function objectNodes(objs: FloorMapShape[], parentKey: string, roomShapeId: string | null, roomName: string | undefined, t: T, furniture: boolean): HomeNode[] {
  const inList = new Set(objs.map((o) => o.id));
  const childrenOf = new Map<string, FloorMapShape[]>();
  const tops: FloorMapShape[] = [];
  for (const o of objs) {
    const host = objectHostOf(o)?.id;
    if (host && inList.has(host) && host !== o.id) childrenOf.set(host, [...(childrenOf.get(host) ?? []), o]);
    else tops.push(o);
  }
  const build = (o: FloorMapShape, key: string, depth: number): HomeNode => {
    const kids = depth < 4 ? (childrenOf.get(o.id) ?? []).map((c) => build(c, `${key}/s:${c.id}`, depth + 1)) : [];
    return rollUp({
      key,
      kind: 'object',
      label: objectLabel(o, t),
      count: kids.length,
      shapeId: o.id,
      roomShapeId,
      roomName,
      hideIds: [o.id],
      floorRoomIds: [],
      zoneRefs: [],
      hidden: 'no',
      reorder: furniture && planCategory(o) === 'furniture',
      movable: isFreeStanding(o),
      children: kids,
    });
  };
  // Loose furniture keeps its drawing order (top first, as a layer list does); the rest reads alphabetically.
  const sorted = [...tops].sort((a, b) => {
    const fa = planCategory(a) === 'furniture', fb = planCategory(b) === 'furniture';
    if (furniture && fa && fb) return (b.zIndex ?? 0) - (a.zIndex ?? 0);
    if (fa !== fb) return fa ? 1 : -1;
    return objectLabel(a, t).localeCompare(objectLabel(b, t), 'sv');
  });
  return sorted.map((o) => build(o, `${parentKey}/s:${o.id}`, 0));
}

function group(kind: NodeKind, key: string, label: string, roomShapeId: string | null, roomName: string | undefined, children: HomeNode[], extra: Partial<HomeNode> = {}): HomeNode {
  return rollUp({ key, kind, label, count: children.length, roomShapeId, roomName, hideIds: [], floorRoomIds: [], zoneRefs: [], hidden: 'no', children, ...extra });
}

/** Hidden state from the shapes, once the tree's ids are known. */
function withHidden(node: HomeNode, byId: Map<string, FloorMapShape>): HomeNode {
  const children = node.children.map((c) => withHidden(c, byId));
  const flags = [
    ...node.hideIds.map((id) => !!byId.get(id)?.hidden),
    ...node.floorRoomIds.map((id) => {
      const r = byId.get(id);
      return !!r && isFloorHidden(r);
    }),
    ...node.zoneRefs.map((z) => {
      const r = byId.get(z.roomShapeId);
      return !!r && (isFloorHidden(r) || !!r.floorZones?.find((x) => x.id === z.zoneId)?.hidden);
    }),
  ];
  return { ...node, children, hidden: hiddenOf(flags), hiddenN: flags.filter(Boolean).length };
}

export interface HomeTree {
  rooms: HomeNode[];
  /** Things in no room ("Utanför rum"), or null when everything is in one. */
  outside: HomeNode | null;
}

/** The home's tree for the current plan. */
export function homeTree(shapes: FloorMapShape[], planId: string | null, t: T): HomeTree {
  const here = shapes.filter((s) => onPlan(s, planId));
  const rooms = here.filter((s) => s.type === 'room');
  const objects = here.filter((s) => isUnifiedObjectShape(s));
  const walls = here.filter(isRealWall);
  const openings = here.filter((s) => s.type === 'opening' && !!s.parentWallId);
  const imports = importsOnPlan(shapes, planId);
  const byId = new Map(shapes.map((s) => [s.id, s]));

  const objectsByRoom = new Map<string | null, FloorMapShape[]>();
  for (const o of objects) {
    const r = objectRoom(o, rooms)?.id ?? null;
    objectsByRoom.set(r, [...(objectsByRoom.get(r) ?? []), o]);
  }

  const wallNodes = (room: FloorMapShape | null, list: FloorMapShape[], parent: string, roomName?: string) =>
    list
      .map((w) => {
        const key = `${parent}/w:${w.id}`;
        const kids = openings
          .filter((o) => o.parentWallId === w.id)
          .map((o) => group('opening', `${key}/o:${o.id}`, openingLabel(o, t, shapes), room?.id ?? null, roomName, [], { shapeId: o.id }));
        return group('wall', key, wallLabel(w, room, shapes, planId, t), room?.id ?? null, roomName, kids, { note: wallLengthNote(w), shapeId: w.id });
      })
      .sort((a, b) => a.label.localeCompare(b.label, 'sv'));

  const branches = (key: string, room: FloorMapShape | null, roomName?: string) => {
    const objs = objectsByRoom.get(room?.id ?? null) ?? [];
    const of = (b: ReturnType<typeof objectBranch>) => objs.filter((o) => objectBranch(o) === b);
    const out: HomeNode[] = [];
    const rid = room?.id ?? null;
    if (room) {
      const zones = [...(room.floorZones ?? [])].reverse();
      out.push(
        group(
          'floor',
          `${key}/floor`,
          t('floormap.tree.floor', 'Golv'),
          rid,
          roomName,
          zones.map((z) =>
            group('zone', `${key}/floor/z:${z.id}`, zoneLabel(z, t), rid, roomName, [], {
              zoneId: z.id,
              zoneRefs: [{ roomShapeId: room.id, zoneId: z.id }],
              reorder: zones.length > 1,
            }),
          ),
          { note: room.surfaceLabel?.trim() || undefined, shapeId: room.id, floorRoomIds: [room.id] },
        ),
      );
      out.push(group('ceiling', `${key}/ceiling`, t('floormap.tree.ceiling', 'Tak'), rid, roomName, objectNodes(of('ceiling'), `${key}/ceiling`, rid, roomName, t, false), { shapeId: room.id }));
    } else if (of('ceiling').length) {
      out.push(group('ceiling', `${key}/ceiling`, t('floormap.tree.ceilingThings', 'I taket'), null, undefined, objectNodes(of('ceiling'), `${key}/ceiling`, null, undefined, t, false)));
    }
    const myWalls = room ? walls.filter((w) => wallTouches(w, room)) : walls.filter((w) => !rooms.some((r) => wallTouches(w, r)));
    if (myWalls.length) out.push(group('walls', `${key}/walls`, t('floormap.tree.walls', 'Väggar'), rid, roomName, wallNodes(room, myWalls, `${key}/walls`, roomName)));
    if (of('furnishing').length) out.push(group('furnishing', `${key}/furnishing`, t('floormap.tree.furnishing', 'Inredning'), rid, roomName, objectNodes(of('furnishing'), `${key}/furnishing`, rid, roomName, t, true)));
    if (of('electrical').length) out.push(group('electrical', `${key}/electrical`, t('floormap.tree.electrical', 'El'), rid, roomName, objectNodes(of('electrical'), `${key}/electrical`, rid, roomName, t, false)));
    if (room) {
      const gave = importsInRoom(room, imports, shapes, rooms);
      if (gave.length) {
        out.push(
          group(
            'drawings',
            `${key}/drawings`,
            t('floormap.tree.drawings', 'Ritningar'),
            rid,
            roomName,
            gave.map(({ imp, shapeIds, zones, floor }) =>
              group('drawing', `${key}/drawings/i:${imp.importId}`, bareName(imp.name, t), rid, roomName, [], {
                importId: imp.importId,
                count: shapeIds.length + zones.length + (floor ? 1 : 0),
              }),
            ),
          ),
        );
      }
    }
    return out;
  };

  const roomNodes = [...rooms]
    .sort((a, b) => roomLabel(a, t).localeCompare(roomLabel(b, t), 'sv'))
    .map((room) => {
      const key = `r:${room.id}`;
      const name = roomLabel(room, t);
      const kids = branches(key, room, name);
      const things = (objectsByRoom.get(room.id) ?? []).length;
      return withHidden(group('room', key, name, room.id, name, kids, { count: things, shapeId: room.id }), byId);
    });

  const outsideKids = branches('out', null);
  const outside = outsideKids.length
    ? withHidden(group('outside', 'out', t('floormap.tree.outside', 'Utanför rum'), null, undefined, outsideKids, { count: (objectsByRoom.get(null) ?? []).length }), byId)
    : null;
  return { rooms: roomNodes, outside };
}

/** Every node, depth first. */
export function walk(nodes: HomeNode[], visit: (n: HomeNode) => void): void {
  for (const n of nodes) {
    visit(n);
    walk(n.children, visit);
  }
}

export function findNode(nodes: HomeNode[], match: (n: HomeNode) => boolean): HomeNode | null {
  for (const n of nodes) {
    if (match(n)) return n;
    const hit = findNode(n.children, match);
    if (hit) return hit;
  }
  return null;
}

/** The keys to open so `key` shows: every prefix of it, itself excluded. */
export function ancestorKeys(key: string): string[] {
  const parts = key.split('/');
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join('/'));
}

/** The row a shape (or a room's zone) has in the tree: the first match, depth first. */
export function nodeKeyOf(tree: HomeTree, shapeId: string, zoneId?: string | null): string | null {
  const all = [...tree.rooms, ...(tree.outside ? [tree.outside] : [])];
  if (zoneId) {
    const z = findNode(all, (n) => n.kind === 'zone' && n.zoneId === zoneId);
    if (z) return z.key;
  }
  return findNode(all, (n) => n.shapeId === shapeId && n.kind !== 'floor' && n.kind !== 'ceiling')?.key ?? null;
}
