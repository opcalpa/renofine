/**
 * Objects in or on other objects: the oven in its housing, the top cabinet on
 * the fridge, the lamp on the mirror, the basins in the vanity, the flush plate
 * over the WC (docs/vaggvyn-som-universellt-verktyg-2026-10.md §2.1).
 *
 * A child stores `metadata.host`: the host's id and where it sits in the
 * host's own frame (mm along and across the host, mm above its underside, the
 * turn relative to it). The executor's host pass (`buildHostSyncPatches`)
 * keeps the relation after every change, whatever moved it — plan drag, wall
 * view, panel field, wall move:
 *
 * - the host moved → the child follows (and its wallRelative with it);
 * - the child moved → still in or on its host: new offset; outside: a new host
 *   or none;
 * - an object with no host lands in or on another on the same wall → hosted.
 *
 * Only objects on the same wall find each other: every one of Jossi's cases
 * hangs on a wall, and it keeps a stool under a table or a sofa on a rug from
 * being carried off with it. A host that later leaves the wall still carries
 * its children (the offset is in the host's frame, not the wall's).
 */

import type { FloorMapShape } from '../../types';
import type { Cutout } from '../../objectLibrary/grammar/rules';
import { Patch, makeUpdatePatch } from '../core/patches';
import { worldPerMm } from '../core/units';
import { hangsIn, isCeilingMounted } from './ceilingHost';
import {
  type Point,
  getObjectDef,
  isUnifiedObjectShape,
  objectDimensionsMM,
  objectElevationMM,
  objectHeightMM,
  objectPlacement,
  worldFromWallRelative,
} from './objectModel';

export interface ObjectHost {
  id: string;
  kind: 'object';
  /** Child centre in the host's frame, mm: along its width, across its depth. */
  alongMM: number;
  acrossMM: number;
  /** Child underside above the host's underside, mm. */
  aboveMM: number;
  /** Child rotation minus host rotation, degrees. */
  turn: number;
}

/** How far over a host's top a thing may sit and still stand on it (a worktop between). */
export const RESTS_ON_MM = 80;
const TOL_MM = 1;
const EPS = 0.01;

export function objectHostOf(shape: FloorMapShape): ObjectHost | null {
  const h = shape.metadata?.host as Partial<ObjectHost> | undefined;
  if (!h || typeof h.id !== 'string') return null;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return { id: h.id, kind: 'object', alongMM: n(h.alongMM), acrossMM: n(h.acrossMM), aboveMM: n(h.aboveMM), turn: n(h.turn) };
}

/** The objects hosted by `hostId`, directly. */
export function objectChildren(hostId: string, shapes: FloorMapShape[]): FloorMapShape[] {
  return shapes.filter((s) => objectHostOf(s)?.id === hostId);
}

/**
 * The children that sit IN the host (not on top of it), as cutouts in the
 * host's elevation: mm from its left and from its top. The grammar draws the
 * host's front around them, so the oven takes its slot in the housing instead
 * of being drawn over a door.
 */
export function hostCutouts(host: FloorMapShape, shapes: FloorMapShape[]): Cutout[] {
  const hostW = objectDimensionsMM(host)?.width;
  const hostH = objectHeightMM(host);
  if (!hostW || !hostH) return [];
  const out: Cutout[] = [];
  for (const child of objectChildren(host.id, shapes)) {
    const at = objectHostOf(child)!;
    const w = objectDimensionsMM(child)?.width;
    const h = objectHeightMM(child);
    if (!w || !h || at.aboveMM >= hostH - TOL_MM || isCeilingMounted(child)) continue;
    out.push({ x: hostW / 2 + at.alongMM - w / 2, y: hostH - at.aboveMM - h, w, h });
  }
  return out;
}

/** The host `child` is built into (inside its body, not resting on its top), with where it sits. */
export function builtInto(child: FloorMapShape, shapes: FloorMapShape[]): { host: FloorMapShape; at: ObjectHost } | null {
  const at = objectHostOf(child);
  if (!at) return null;
  const host = shapes.find((s) => s.id === at.id);
  const hostH = host ? objectHeightMM(host) : null;
  // A downlight hangs from a lowered ceiling; it is not built into its body.
  if (!host || !hostH || at.aboveMM >= hostH - TOL_MM || isCeilingMounted(child)) return null;
  return { host, at };
}

const isInsetBasin = (s: FloorMapShape) => {
  const g = getObjectDef(s)?.grammar;
  return g?.kind === 'basin' && !!g.inset;
};

/** The host whose top an inset basin is set down into (resting on it, not in its body), with where it sits. */
export function setIntoTop(child: FloorMapShape, shapes: FloorMapShape[]): { host: FloorMapShape; at: ObjectHost } | null {
  const at = objectHostOf(child);
  if (!at || !isInsetBasin(child)) return null;
  const host = shapes.find((s) => s.id === at.id);
  const hostH = host ? objectHeightMM(host) : null;
  if (!host || !hostH || at.aboveMM < hostH - TOL_MM || at.aboveMM > hostH + RESTS_ON_MM) return null;
  return { host, at };
}

/** The inset basins set into `host`'s top (the two in a double vanity). */
export function basinsInTop(host: FloorMapShape, shapes: FloorMapShape[]): { child: FloorMapShape; at: ObjectHost }[] {
  return objectChildren(host.id, shapes)
    .map((child) => ({ child, set: setIntoTop(child, shapes) }))
    .filter((c): c is { child: FloorMapShape; set: { host: FloorMapShape; at: ObjectHost } } => !!c.set)
    .map(({ child, set }) => ({ child, at: set.at }));
}

/** `ids` plus everything hosted in them, at any depth (what a delete takes along). */
export function withHostedDescendants(ids: Iterable<string>, shapes: FloorMapShape[]): Set<string> {
  const out = new Set(ids);
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of shapes) {
      const h = objectHostOf(s);
      if (h && out.has(h.id) && !out.has(s.id)) {
        out.add(s.id);
        grew = true;
      }
    }
  }
  return out;
}

/**
 * A copy's pointers to other things follow the copy: it keeps its host only when the host was copied with it, and
 * books copied with their shelf are the copy's books (without it they are books of their own, shelfBooks.ts).
 * Every way of copying goes through here; pasted books used to stay the original shelf's (Fable review 18 Dec).
 */
export function remapHost(copy: FloorMapShape, idMap: Map<string, string>): void {
  const h = objectHostOf(copy);
  const shelfId = copy.metadata?.onShelf;
  if (!h && typeof shelfId !== 'string') return;
  const metadata = { ...copy.metadata } as Record<string, unknown>;
  if (h) {
    const mapped = idMap.get(h.id);
    if (mapped) metadata.host = { ...h, id: mapped };
    else delete metadata.host;
  }
  if (typeof shelfId === 'string') {
    const mapped = idMap.get(shelfId);
    if (mapped) metadata.onShelf = mapped;
    else delete metadata.onShelf;
  }
  copy.metadata = metadata as FloorMapShape['metadata'];
}

// ── Geometry ───────────────────────────────────────────────────────────

interface Box {
  center: Point;
  rotation: number;
  width: number;
  depth: number;
  bottom: number;
  height: number;
}

type WallLookup = (id: string) => FloorMapShape | undefined;

/** On a wall the row is the truth (some paths write only it); off a wall the placement is. */
function box(shape: FloorMapShape, wallOf?: WallLookup): Box | null {
  const dims = objectDimensionsMM(shape);
  if (!dims) return null;
  const wall = shape.wallRelative?.wallId ? wallOf?.(shape.wallRelative.wallId) : undefined;
  const fromRow = wall && shape.wallRelative ? worldFromWallRelative(shape.wallRelative, wall) : null;
  const placement = objectPlacement(shape);
  const center = fromRow?.center ?? placement.center;
  const rotation = placement.rotation;
  return {
    center,
    rotation,
    width: shape.wallRelative?.width ?? dims.width,
    depth: shape.wallRelative?.depth ?? dims.depth,
    bottom: objectElevationMM(shape) ?? 0,
    height: objectHeightMM(shape) ?? 0,
  };
}

/** Where `child` sits in `host`'s frame. */
export function hostOffset(child: FloorMapShape, host: FloorMapShape, wallOf?: WallLookup): ObjectHost | null {
  const c = box(child, wallOf);
  const h = box(host, wallOf);
  if (!c || !h) return null;
  const ppm = worldPerMm();
  const rad = (h.rotation * Math.PI) / 180;
  const dx = (c.center.x - h.center.x) / ppm;
  const dy = (c.center.y - h.center.y) / ppm;
  return {
    id: host.id,
    kind: 'object',
    alongMM: dx * Math.cos(rad) + dy * Math.sin(rad),
    acrossMM: -dx * Math.sin(rad) + dy * Math.cos(rad),
    aboveMM: c.bottom - h.bottom,
    turn: c.rotation - h.rotation,
  };
}

/** Area seen on the wall, mm² — a host is always bigger than what it holds. */
const faceArea = (b: Box) => b.width * b.height;

/**
 * How far above `host`'s top `child` may sit and still belong to it, mm: a
 * thing standing on it (a worktop between), a lamp over a mirror, the flush
 * plate on the wall over its WC (Jossi's bathroom: the plate 1 000 up, the
 * bowl 420).
 */
export function reachAboveMM(child: FloorMapShape, host: FloorMapShape): number {
  const c = getObjectDef(child)?.grammar;
  const h = getObjectDef(host)?.grammar;
  if (c?.kind === 'flushPlate' && h?.kind === 'toilet') return FLUSH_PLATE_REACH_MM;
  if (c?.kind === 'light' && (c.form === 'wall' || c.form === 'strip') && h?.kind === 'mirror') return LAMP_OVER_MIRROR_MM;
  return RESTS_ON_MM;
}

/** A flush plate this far over its WC's top still belongs to it, mm. */
export const FLUSH_PLATE_REACH_MM = 1200;
/** A lamp this far over a mirror's top edge is the mirror's lamp, mm. */
export const LAMP_OVER_MIRROR_MM = 300;

/**
 * Is `child` in or on `host`? Both on the same wall; the child's span along the
 * wall inside the host's, and its height inside the host's (the oven, the lamp
 * on the mirror) or its underside on (or over, `reachAboveMM`) the host's top
 * (the top cabinet on the fridge, the sink on its unit, the plate over the WC).
 * A ceiling fitting is in a lowered ceiling that holds it, seen from above.
 */
export function sitsInOrOn(child: FloorMapShape, host: FloorMapShape): boolean {
  if (isCeilingMounted(child)) return hangsIn(child, host);
  const cr = child.wallRelative;
  const hr = host.wallRelative;
  if (!cr?.wallId || cr.wallId !== hr?.wallId) return false;
  const c = box(child);
  const h = box(host);
  if (!c || !h || faceArea(c) >= faceArea(h)) return false;
  const from = cr.distanceFromWallStart;
  const hFrom = hr.distanceFromWallStart;
  if (from < hFrom - TOL_MM || from + c.width > hFrom + h.width + TOL_MM) return false;
  const top = c.bottom + c.height;
  const hTop = h.bottom + h.height;
  const inside = c.bottom >= h.bottom - TOL_MM && top <= hTop + TOL_MM;
  const on = c.bottom >= hTop - TOL_MM && c.bottom <= hTop + reachAboveMM(child, host);
  return inside || on;
}

/** The smallest object `child` sits in or on, or null. */
export function findObjectHost(child: FloorMapShape, shapes: FloorMapShape[]): FloorMapShape | null {
  if (!isUnifiedObjectShape(child) || (!child.wallRelative?.wallId && !isCeilingMounted(child))) return null;
  let best: { shape: FloorMapShape; area: number } | null = null;
  for (const s of shapes) {
    if (s.id === child.id || !isUnifiedObjectShape(s) || !sitsInOrOn(child, s)) continue;
    const b = box(s);
    if (!b) continue;
    const area = faceArea(b);
    if (!best || area < best.area) best = { shape: s, area };
  }
  return best?.shape ?? null;
}

/** Inverse of worldFromWallRelative: the row for a centre on `wall`, mm. */
function wallRelativeAt(
  center: Point,
  width: number,
  depth: number,
  wall: FloorMapShape
): { distanceFromWallStart: number; perpendicularOffset: number } | null {
  const c = wall.coordinates as { x1: number; y1: number; x2: number; y2: number };
  if (typeof c?.x1 !== 'number') return null;
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (L === 0) return null;
  const ux = (c.x2 - c.x1) / L;
  const uy = (c.y2 - c.y1) / L;
  const ppm = worldPerMm();
  const along = ((center.x - c.x1) * ux + (center.y - c.y1) * uy) / ppm;
  const perp = ((center.x - c.x1) * -uy + (center.y - c.y1) * ux) / ppm;
  return { distanceFromWallStart: along - width / 2, perpendicularOffset: perp - depth / 2 };
}

/** The child's shape updates to sit at `offset` in `host` as it is now. */
function followUpdates(child: FloorMapShape, host: FloorMapShape, offset: ObjectHost, wallOf: WallLookup): Partial<FloorMapShape> | null {
  const c = box(child, wallOf);
  const h = box(host, wallOf);
  if (!c || !h) return null;
  const ppm = worldPerMm();
  const rad = (h.rotation * Math.PI) / 180;
  const center = {
    x: h.center.x + (offset.alongMM * Math.cos(rad) - offset.acrossMM * Math.sin(rad)) * ppm,
    y: h.center.y + (offset.alongMM * Math.sin(rad) + offset.acrossMM * Math.cos(rad)) * ppm,
  };
  const rotation = h.rotation + offset.turn;
  const bottom = h.bottom + offset.aboveMM;
  const same =
    Math.abs(center.x - c.center.x) < EPS &&
    Math.abs(center.y - c.center.y) < EPS &&
    Math.abs(rotation - c.rotation) < EPS &&
    Math.abs(bottom - c.bottom) < 0.5 &&
    (child.wallRelative?.wallId ?? null) === (host.wallRelative?.wallId ?? null);
  if (same) return null;

  const wall = host.wallRelative?.wallId ? wallOf(host.wallRelative.wallId) : undefined;
  const rel = wall ? wallRelativeAt(center, c.width, c.depth, wall) : null;
  const wallRelative =
    wall && rel
      ? {
          wallId: wall.id,
          width: c.width,
          depth: c.depth,
          height: c.height,
          elevationBottom: bottom,
          ...rel,
        }
      : undefined;
  // On the wall the row is the truth: derive the centre from it, as the wall sync does.
  const placed = wallRelative && wall ? worldFromWallRelative(wallRelative, wall) : null;
  const at = placed?.center ?? center;
  return {
    rotation,
    wallRelative,
    coordinates: { points: [{ x: at.x, y: at.y }, { x: at.x + 1, y: at.y + 1 }] },
    metadata: { ...child.metadata, placementX: at.x, placementY: at.y, rotation, elevationBottom: bottom },
  };
}

export type HostGapSide = 'left' | 'right' | 'below';

/**
 * Where a hosted child sits, as Avstånd measured in its host rather than to
 * the wall: mm to the host's left and right side as seen from the front, and
 * below to the host's underside (built in) or its top (standing on it). Null
 * for a child turned in its host, which has no clean left and right.
 */
export function hostGaps(child: FloorMapShape, shapes: FloorMapShape[]): { host: FloorMapShape; gaps: Record<HostGapSide, number> } | null {
  const at = objectHostOf(child);
  const host = at ? shapes.find((s) => s.id === at.id) : undefined;
  const hostW = host ? objectDimensionsMM(host)?.width : undefined;
  const hostH = host ? objectHeightMM(host) : null;
  const w = objectDimensionsMM(child)?.width;
  if (!at || !host || !hostW || !hostH || !w || Math.abs(at.turn) > 0.5 || isCeilingMounted(child)) return null;
  const restsOn = at.aboveMM >= hostH - TOL_MM;
  return {
    host,
    gaps: {
      left: hostW / 2 + at.alongMM - w / 2,
      right: hostW / 2 - at.alongMM - w / 2,
      below: restsOn ? at.aboveMM - hostH : at.aboveMM,
    },
  };
}

/** The child's shape updates for `side` to measure `mm` in its host; it never leaves the host. */
export function moveInHost(child: FloorMapShape, side: HostGapSide, mm: number, shapes: FloorMapShape[]): Partial<FloorMapShape> | null {
  const found = hostGaps(child, shapes);
  const at = objectHostOf(child);
  if (!found || !at) return null;
  const { host } = found;
  const hostW = objectDimensionsMM(host)!.width;
  const hostH = objectHeightMM(host)!;
  const w = objectDimensionsMM(child)!.width;
  const h = objectHeightMM(child) ?? 0;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), v));
  const next = { ...at };
  if (side === 'left') next.alongMM = clamp(mm, 0, hostW - w) - hostW / 2 + w / 2;
  else if (side === 'right') next.alongMM = hostW / 2 - w / 2 - clamp(mm, 0, hostW - w);
  else next.aboveMM = at.aboveMM >= hostH - TOL_MM ? hostH + clamp(mm, 0, RESTS_ON_MM) : clamp(mm, 0, hostH - h);
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const wallOf: WallLookup = (id) => {
    const s = byId.get(id);
    return s?.type === 'wall' ? s : undefined;
  };
  const updates = followUpdates(child, host, next, wallOf);
  return updates ? { ...updates, metadata: { ...updates.metadata, host: next } } : null;
}

const sameOffset = (a: ObjectHost, b: ObjectHost) =>
  a.id === b.id &&
  Math.abs(a.alongMM - b.alongMM) < 0.5 &&
  Math.abs(a.acrossMM - b.acrossMM) < 0.5 &&
  Math.abs(a.aboveMM - b.aboveMM) < 0.5 &&
  Math.abs(a.turn - b.turn) < EPS;

/**
 * The executor's host pass. `touched` are the ids the step changed. Objects
 * are visited biggest first, so a host has settled before its children follow
 * it (the lamp on the mirror on the vanity).
 */
export function buildHostSyncPatches(shapes: FloorMapShape[], touched: Set<string>): Patch[] {
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const wallOf: WallLookup = (id) => {
    const w = byId.get(id);
    return w?.type === 'wall' ? w : undefined;
  };
  const objects = shapes
    .filter(isUnifiedObjectShape)
    .map((s) => ({ s, b: box(s, wallOf) }))
    .filter((o): o is { s: FloorMapShape; b: Box } => !!o.b)
    .sort((p, q) => faceArea(q.b) - faceArea(p.b))
    .map((o) => o.s.id);
  const moved = new Set(touched);
  const patches: Patch[] = [];
  const apply = (shape: FloorMapShape, updates: Partial<FloorMapShape>) => {
    patches.push(makeUpdatePatch(shape, updates));
    byId.set(shape.id, { ...shape, ...updates });
  };

  for (const id of objects) {
    const child = byId.get(id)!;
    const current = objectHostOf(child);
    const host = current ? byId.get(current.id) : undefined;

    // The host moved (alone, or with the child in one selection): follow it.
    if (current && host && moved.has(host.id)) {
      const updates = followUpdates(child, host, current, wallOf);
      if (updates) {
        apply(child, updates);
        moved.add(child.id);
      }
      continue;
    }
    if (!touched.has(child.id) && (!current || host)) continue;
    // Changed but not moved (a colour, a name): the relation stands.
    if (current && host) {
      const now = hostOffset(child, host, wallOf);
      if (now && sameOffset(current, now)) continue;
    }

    // The child itself moved (or lost its host): keep, move to, or leave a host.
    const next = host && sitsInOrOn(child, host) ? host : findObjectHost(child, [...byId.values()]);
    if (!next) {
      if (current) {
        const metadata = { ...child.metadata };
        delete metadata.host;
        apply(child, { metadata });
      }
      continue;
    }
    const offset = hostOffset(child, next, wallOf);
    if (!offset || (current && sameOffset(current, offset))) continue;
    apply(child, { metadata: { ...child.metadata, host: offset } });
  }
  return patches;
}
