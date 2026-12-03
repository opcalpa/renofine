/**
 * Koppla före skapa (BACKLOG import-one-door-ask-and-suggest, fas 2): an
 * imported object that lands where one of its kind already stands updates
 * that one — same id, the drawing's size and sort — instead of being added
 * beside it. So a wall view refines the plan (the plan's 600 module becomes
 * the tall fridge cabinet the view draws there), and the same sheet read
 * twice gives one of everything, not two.
 *
 * Every import also carries an `importId` (and the file's name), so all it
 * added can be listed and taken out again in one step.
 *
 * Pure: shapes in, what to add and what to update out.
 */

import type { FloorMapShape, FloorZone } from '../types';

/** A cabinet standing on the floor and one hung on the wall never stand in for each other. */
const HUNG_FROM_MM = 600;
/** Along the wall, this share of the narrower one overlapping makes it the same place. */
const SAME_PLACE_SHARE = 0.5;
/** Kinds a wall view brings: what it may replace. Lamps and sockets are never cabinets. */
const FURNISHING: ReadonlySet<string> = new Set(['kitchen', 'appliances', 'plumbing', 'furniture', 'custom']);

export interface Landing {
  add: FloorMapShape[];
  update: { id: string; updates: Partial<FloorMapShape> }[];
  /** What an earlier view of the same wall put there that this view no longer draws (rev B took it out). */
  remove?: string[];
  /** Changed by hand since a view drew it: stays as the user made it (handändrat vinner). */
  kept?: string[];
  /** Of the updates, those the view draws exactly as they already stand. */
  same?: number;
}

/** What a wall view drew an object as, mm along and up the wall: a later view tells the user's edit from its own. */
export interface DrawnAs {
  from: number;
  width: number;
  bottom: number;
  height: number;
}
/** Closer than this, mm, the object stands as drawn. */
const SAME_MM = 5;

export const drawnAsOf = (s: FloorMapShape): DrawnAs => ({
  from: s.wallRelative!.distanceFromWallStart,
  width: s.wallRelative!.width,
  bottom: s.wallRelative!.elevationBottom ?? 0,
  height: s.wallRelative!.height,
});

const sameAs = (a: DrawnAs, b: DrawnAs) => (Object.keys(a) as (keyof DrawnAs)[]).every((k) => Math.abs(a[k] - b[k]) <= SAME_MM);

/** Moved or resized on the wall since a view drew it. Never drawn by a view: not a hand edit of one. */
export function handEdited(s: FloorMapShape): boolean {
  const was = s.metadata?.drawnAs as DrawnAs | undefined;
  return !!was && !!s.wallRelative && !sameAs(was, drawnAsOf(s));
}

const along = (s: FloorMapShape) => {
  const r = s.wallRelative!;
  return [r.distanceFromWallStart, r.distanceFromWallStart + r.width] as const;
};
const hung = (s: FloorMapShape) => (s.wallRelative?.elevationBottom ?? 0) >= HUNG_FROM_MM;

/** The incoming object as an update of the one already there: the drawing's size and sort, the user's own data kept. */
function takeOver(existing: FloorMapShape, incoming: FloorMapShape): Partial<FloorMapShape> {
  const { id: _id, ...rest } = incoming;
  const kept = { ...existing.metadata };
  // A different kind takes nothing of the old one's size or kind: a plan's basin box (450 deep, fixtureKind basin)
  // that a wall view's mirror landed on drew a 450 mm mirror (Rum 4, 27 nov). The mirror has the library's depth.
  if (existing.metadata?.unifiedObjectId !== incoming.metadata?.unifiedObjectId) {
    for (const key of ['customDepthMM', 'customWidthMM', 'footprint', 'fixtureKind', 'origin']) delete kept[key];
  }
  return { ...rest, roomId: existing.roomId ?? incoming.roomId, metadata: { ...kept, ...incoming.metadata } };
}

/** Wall-hosted objects (a wall view's cabinets): same wall, same tier, overlapping ≥ half along the wall. */
export function landOnWall(incoming: FloorMapShape[], existing: FloorMapShape[]): Landing {
  const taken = new Set<string>();
  const out: Required<Landing> = { add: [], update: [], remove: [], kept: [], same: 0 };
  // Each piece remembers how the view drew it.
  incoming = incoming.map((c) => (c.wallRelative ? { ...c, metadata: { ...c.metadata, drawnAs: drawnAsOf(c) } } : c));
  for (const c of incoming) {
    if (!c.wallRelative) {
      out.add.push(c);
      continue;
    }
    const [l1, r1] = along(c);
    const match = existing.find((e) => {
      if (taken.has(e.id) || !e.wallRelative || e.wallRelative.wallId !== c.wallRelative!.wallId) return false;
      if (!e.metadata?.isUnifiedObject || !FURNISHING.has(e.objectCategory ?? '') || hung(e) !== hung(c)) return false;
      const [l2, r2] = along(e);
      return Math.min(r1, r2) - Math.max(l1, l2) >= SAME_PLACE_SHARE * Math.min(r1 - l1, r2 - l2);
    });
    if (!match) {
      out.add.push(c);
      continue;
    }
    taken.add(match.id);
    if (handEdited(match)) {
      out.kept.push(match.id);
      continue;
    }
    if (match.metadata?.unifiedObjectId === c.metadata?.unifiedObjectId && sameAs(drawnAsOf(match), drawnAsOf(c))) out.same++;
    out.update.push({ id: match.id, updates: takeOver(match, c) });
  }
  // A later view of the same wall: what the earlier one drew and this one does not is gone, in the tiers this view
  // brings (unticked upper cabinets take nothing away). Changed by hand, it stays.
  const walls = new Set(incoming.filter((c) => c.wallRelative).map((c) => c.wallRelative!.wallId));
  const tiers = new Set(incoming.filter((c) => c.wallRelative).map(hung));
  for (const e of existing) {
    if (taken.has(e.id) || !e.metadata?.drawnAs || !e.wallRelative || !walls.has(e.wallRelative.wallId) || !tiers.has(hung(e))) continue;
    if (handEdited(e)) out.kept.push(e.id);
    else out.remove.push(e.id);
  }
  return out;
}

const placement = (s: FloorMapShape) => ({ x: (s.metadata?.placementX as number) ?? 0, y: (s.metadata?.placementY as number) ?? 0 });

/** Free objects (lamps, sockets, switches): the same library object within `reach` (world units). */
export function landByPosition(incoming: FloorMapShape[], existing: FloorMapShape[], reach: number): Landing {
  const taken = new Set<string>();
  const out: Landing = { add: [], update: [] };
  for (const c of incoming) {
    const kind = c.metadata?.unifiedObjectId;
    const p = placement(c);
    const match = existing.find((e) => {
      if (taken.has(e.id) || !kind || e.metadata?.unifiedObjectId !== kind) return false;
      const q = placement(e);
      return Math.hypot(p.x - q.x, p.y - q.y) <= reach;
    });
    if (!match) {
      out.add.push(c);
      continue;
    }
    taken.add(match.id);
    out.update.push({ id: match.id, updates: takeOver(match, c) });
  }
  return out;
}

const centroid = (pts: { x: number; y: number }[]) => ({
  x: pts.reduce((n, p) => n + p.x, 0) / pts.length,
  y: pts.reduce((n, p) => n + p.y, 0) / pts.length,
});

/** A room's zones with the sheet's added: a zone already lying where a new one lands is replaced, not doubled. */
export function landZones(current: FloorZone[], incoming: FloorZone[], reach: number): FloorZone[] {
  const kept = current.filter(
    (z) =>
      !incoming.some((n) => {
        if (!z.points.length || !n.points.length) return false;
        const a = centroid(z.points), b = centroid(n.points);
        return Math.hypot(a.x - b.x, a.y - b.y) <= reach;
      })
  );
  return [...kept, ...incoming];
}

export interface ImportOnPlan {
  importId: string;
  name: string | null;
  /** When it came in (the id carries the time). */
  at: Date | null;
  /** Shapes it added that are still on the plan. */
  shapeIds: string[];
  /** Rooms holding zones it added. */
  zoneRooms: string[];
  /** Rooms it gave their floor (a layer sheet laid on the plan: `metadata.floorFrom`). Removing it leaves them. */
  floorRooms?: string[];
}

/** Every import on the plan, newest first. */
export function importsOnPlan(shapes: FloorMapShape[], planId: string | null): ImportOnPlan[] {
  const byId = new Map<string, ImportOnPlan>();
  const entry = (importId: string) => {
    let e = byId.get(importId);
    if (!e) {
      const ms = Number(importId.match(/(\d{12,})$/)?.[1]);
      e = { importId, name: null, at: Number.isFinite(ms) ? new Date(ms) : null, shapeIds: [], zoneRooms: [], floorRooms: [] };
      byId.set(importId, e);
    }
    return e;
  };
  for (const s of shapes) {
    if (planId && s.planId && s.planId !== planId) continue;
    const id = s.metadata?.importId;
    if (typeof id === 'string') {
      const e = entry(id);
      e.shapeIds.push(s.id);
      if (!e.name && typeof s.metadata?.importName === 'string') e.name = s.metadata.importName;
    }
    const floorFrom = s.metadata?.floorFrom as { importId?: unknown; name?: unknown } | undefined;
    if (s.type === 'room' && typeof floorFrom?.importId === 'string') {
      const e = entry(floorFrom.importId);
      e.floorRooms!.push(s.id);
      if (!e.name && typeof floorFrom.name === 'string') e.name = floorFrom.name;
    }
    for (const z of s.floorZones ?? []) {
      if (!z.importId) continue;
      const e = entry(z.importId);
      if (!e.zoneRooms.includes(s.id)) e.zoneRooms.push(s.id);
    }
  }
  return [...byId.values()].sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0));
}
