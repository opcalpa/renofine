/**
 * Lay plan rev B over rev A on the plan (BACKLOG twin-drawings-accumulate):
 * what `planRevision.ts` decided, carried out through the editor's own
 * commands, as ONE undo step.
 *
 * Walls the revision moves are updated the way a dragged wall end is (the
 * executor's reconciler then fits the rooms to them), walls it adds or leaves
 * out are drawn or deleted like any other, openings ride their walls. Rooms
 * keep their identity, name, floor and colour by their label point; a room
 * only rev B has (a new wall split one) comes in with rev B's name. Changed by
 * hand since rev A: left exactly as the user made it.
 */

import { v4 as uuidv4 } from 'uuid';
import type { DrawingOrigin, FloorMapShape, LineCoordinates, PolygonCoordinates } from '../types';
import { useFloorMapStore } from '../store';
import { commit, transaction } from './core/executor';
import { execute } from './core/commands';
import type { Patch } from './core/patches';
import { makeUpdatePatch } from './core/patches';
import { mmToWorld, worldToMm } from './core/units';
import { originOf, openingDrawnAsOf, wallAsOf, wallHandEdited, openingHandEdited, type OpeningReadAs, type WallAs } from './drawingOrigin';
import {
  alignRevision,
  changeCounts,
  diffPlanRevision,
  fitAfterScalingOld,
  fitsRevision,
  newRooms,
  placePoint,
  scaleFault,
  type Fit,
  type NewOpening,
  type OldOpening,
  type OldWall,
  type RevisionDiff,
  type Seg,
} from './planRevision';
import { tidyImport } from './importSelfCheck';
import { stampAsDrawn } from './importStamp';
import { ASK_ROOM_M2, closeImportGaps, previewVectorImport } from './vectorImport';
import type { ScaleCandidate } from '@/lib/vectorPlan/scale';
import type { RoomLabel } from '@/lib/vectorPlan/labels';
import { RAILING_HEIGHT_MM } from '../utils/wallKind';

const WALL_HEIGHT_MM = 2700;

interface Pt {
  x: number;
  y: number;
}

/** Rev B as read, in world units, in its own frame (the alignment finds where it lies). */
export interface IncomingPlan {
  walls: (Seg & { railing?: boolean })[];
  openings: (NewOpening & { hingeAtStart?: boolean; swingsLeft?: boolean })[];
  rooms: { points: Pt[]; name: string; unnamed: boolean; balcony: boolean; areaM2: number }[];
}

/** Rev B as the reader reads it, the same reading a first import of it would place. */
export function incomingPlan(candidate: ScaleCandidate, labels: RoomLabel[], roomFallbackName: (n: number, kind?: 'balcony') => string): IncomingPlan {
  const { plan, names, unnamed } = previewVectorImport(candidate, labels, roomFallbackName);
  const W = mmToWorld;
  const railings = new Set(plan.railings);
  return {
    walls: plan.walls.map((w, i) => ({ x1: W(w.x1), y1: W(w.y1), x2: W(w.x2), y2: W(w.y2), thicknessMM: w.thicknessMm, railing: railings.has(i) })),
    openings: plan.openings.map((o) => ({ wall: o.wallIndex, t: o.t, kind: o.kind, widthMM: o.widthMm, hingeAtStart: o.hingeAtStart, swingsLeft: o.swingsLeft })),
    rooms: candidate.result.rooms.map((r, i) => ({
      points: r.points.map((p) => ({ x: W(p.x), y: W(p.y) })),
      name: names[i],
      unnamed: unnamed[i],
      balcony: r.kind === 'balcony',
      areaM2: parseFloat((r.areaMm2 / 1e6).toFixed(2)),
    })),
  };
}

/** What the revision will do, in numbers, said before anything changes. */
export interface RevisionPlan {
  drawingId: string;
  /** The revision this one becomes (2 = rev B). */
  rev: number;
  fits: boolean;
  /** Rev B is this much larger in everything (1.12), when every wall says so; else null. */
  scaleFactor: number | null;
  fit: Fit;
  diff: RevisionDiff;
  /** Rev B rooms that no room on the plan is. */
  roomsAdded: number[];
}

const onPlan = (s: FloorMapShape, planId: string | null) => !planId || !s.planId || s.planId === planId;
const ofDrawing = (s: FloorMapShape, drawingId: string, planId: string | null) => onPlan(s, planId) && originOf(s)?.drawingId === drawingId;

const lineOf = (s: FloorMapShape) => s.coordinates as LineCoordinates;
const lengthMM = (s: FloorMapShape) => {
  const c = lineOf(s);
  return worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1));
};

function oldParts(shapes: FloorMapShape[], drawingId: string, planId: string | null) {
  const mpw = worldToMm(1);
  const walls = shapes.filter((s) => s.type === 'wall' && ofDrawing(s, drawingId, planId));
  const byId = new Map(shapes.filter((s) => s.type === 'wall').map((w) => [w.id, w]));
  const oldWalls: OldWall[] = walls.map((w) => {
    const read = w.metadata?.readAs as WallAs | undefined;
    return { id: w.id, as: read && typeof read.x1 === 'number' ? read : wallAsOf(w), handEdited: wallHandEdited(w, mpw) };
  });
  const oldOpenings: OldOpening[] = shapes
    .filter((s) => s.type === 'opening' && s.parentWallId && byId.has(s.parentWallId) && ofDrawing(s, drawingId, planId))
    .map((o) => {
      const wall = byId.get(o.parentWallId!)!;
      const c = lineOf(wall);
      const t = o.positionOnWall ?? 0.5;
      const read = o.metadata?.readAs as OpeningReadAs | undefined;
      return {
        id: o.id,
        wallId: wall.id,
        at: read && typeof read.x === 'number' ? { x: read.x, y: read.y } : { x: c.x1 + (c.x2 - c.x1) * t, y: c.y1 + (c.y2 - c.y1) * t },
        kind: o.openingKind ?? 'door',
        widthMM: Number(o.metadata?.widthMM ?? 0),
        handEdited: openingHandEdited(o, lengthMM(wall)),
      };
    });
  return { walls, oldWalls, oldOpenings };
}

/** What rev B of `drawingId` would change on the plan, worked out without changing it. */
export function planRevision(drawingId: string, incoming: IncomingPlan, shapes: FloorMapShape[], planId: string | null): RevisionPlan {
  const wpm = mmToWorld(1);
  const { oldWalls, oldOpenings } = oldParts(shapes, drawingId, planId);
  const fit = alignRevision(oldWalls.map((w) => w.as), incoming.walls, wpm);
  const fits = fitsRevision(fit, oldWalls.length, incoming.walls.length);
  const scaleFactor = scaleFault(fit, oldWalls.length, incoming.walls.length);
  const diff = diffPlanRevision(oldWalls, oldOpenings, incoming.walls, incoming.openings, fit, wpm);
  const rooms = shapes.filter((s) => s.type === 'room' && onPlan(s, planId)).map((r) => (r.coordinates as PolygonCoordinates).points ?? []);
  const roomsAdded = newRooms(rooms, incoming.rooms.map((r) => r.points.map((p) => placePoint(p, fit))));
  const rev = Math.max(1, ...shapes.filter((s) => ofDrawing(s, drawingId, planId)).map((s) => originOf(s)!.rev)) + 1;
  return { drawingId, rev, fits, scaleFactor, fit, diff, roomsAdded };
}

/** How the revision went, for the toast. */
export interface RevisionResult {
  moved: number;
  added: number;
  removed: number;
  kept: number;
  doorsMoved: number;
  doorsAdded: number;
  doorsRemoved: number;
  roomsAdded: number;
}

export interface ApplyRevisionOptions {
  drawingId: string;
  incoming: IncomingPlan;
  /** Rev B differs in scale: 'old' grows (or shrinks) the plan to rev B, 'new' reads rev B in the plan's scale. */
  scale?: 'old' | 'new';
  importName?: string;
  undoLabel: string;
  /** Rev B's sheet, already in storage: replaces rev A's under the plan. */
  underlay?: { storagePath: string; name: string; pageWidthPt: number; pageHeightPt: number; mmPerPt: number };
}

const scaleAbout = (p: Pt, f: number, about: Pt): Pt => ({ x: about.x + (p.x - about.x) * f, y: about.y + (p.y - about.y) * f });

/** Rev A grown or shrunk by `f` about `about`, the way "Ange ett mått" scales a drawing, what it remembers too. */
function scaleDrawing(drawingId: string, planId: string | null, f: number, about: Pt, label: string) {
  const shapes = useFloorMapStore.getState().shapes;
  const ids = shapes.filter((s) => ofDrawing(s, drawingId, planId) && s.type !== 'opening').map((s) => s.id);
  // A door keeps its measure from the wall's end when the wall grows, so its share along the wall moves:
  // that is the scaling, not the user's hand. What was already the user's stays so.
  const walls = new Map(shapes.filter((s) => s.type === 'wall').map((w) => [w.id, w]));
  const asDrawn = new Set(
    shapes
      .filter((s) => s.type === 'opening' && ofDrawing(s, drawingId, planId) && walls.has(s.parentWallId ?? ''))
      .filter((o) => !openingHandEdited(o, lengthMM(walls.get(o.parentWallId!)!)))
      .map((o) => o.id),
  );
  const span = mmToWorld(1000);
  execute('plan.scaleGroup', { ids, from: about, to: { x: about.x + span, y: about.y }, realMM: 1000 * f });
  const changes: { id: string; updates: Partial<FloorMapShape> }[] = [];
  for (const s of useFloorMapStore.getState().shapes) {
    if (!ofDrawing(s, drawingId, planId)) continue;
    const m = { ...s.metadata };
    for (const key of ['readAs', 'drawnAs'] as const) {
      const v = m[key] as Partial<WallAs & OpeningReadAs> | undefined;
      if (s.type === 'wall' && v && typeof v.x1 === 'number') {
        const a = scaleAbout({ x: v.x1, y: v.y1! }, f, about), b = scaleAbout({ x: v.x2!, y: v.y2! }, f, about);
        m[key] = { ...v, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
      } else if (s.type === 'opening' && key === 'readAs' && v && typeof v.x === 'number') {
        m[key] = { ...v, ...scaleAbout({ x: v.x, y: v.y! }, f, about) };
      }
    }
    if (asDrawn.has(s.id)) m.drawnAs = openingDrawnAsOf(s);
    changes.push({ id: s.id, updates: { metadata: m } });
  }
  if (changes.length) execute('shapes.update', { label, changes });
}

const project = (p: Pt, c: LineCoordinates) => {
  const dx = c.x2 - c.x1, dy = c.y2 - c.y1;
  const len2 = dx * dx + dy * dy || 1;
  return Math.max(0, Math.min(1, ((p.x - c.x1) * dx + (p.y - c.y1) * dy) / len2));
};

const centroid = (pts: Pt[]) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });
const inside = (p: Pt, poly: Pt[]) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
};

/** Where two lines cross, or null when they run (nearly) side by side. */
function crossing(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const r = { x: b.x - a.x, y: b.y - a.y }, q = { x: d.x - c.x, y: d.y - c.y };
  const den = r.x * q.y - r.y * q.x;
  if (Math.abs(den) < 1e-9 * Math.hypot(r.x, r.y) * Math.hypot(q.x, q.y) + 1e-12) return null;
  const t = ((c.x - a.x) * q.y - (c.y - a.y) * q.x) / den;
  return { x: a.x + r.x * t, y: a.y + r.y * t };
}

/** Each end of `s` that stops on a wall as rev A drew it moves onto that wall where it stands now. */
function seatOn(s: Seg, walls: { was: WallAs; now: LineCoordinates }[]): Seg {
  const reachOf = (w: WallAs) => mmToWorld(w.thicknessMM / 2 + 20);
  const end = (p: Pt, other: Pt): Pt => {
    for (const { was, now } of walls) {
      const dx = was.x2 - was.x1, dy = was.y2 - was.y1;
      const len = Math.hypot(dx, dy) || 1;
      const along = ((p.x - was.x1) * dx + (p.y - was.y1) * dy) / len;
      const across = Math.abs((p.x - was.x1) * dy - (p.y - was.y1) * dx) / len;
      const reach = reachOf(was);
      if (across > reach || along < -reach || along > len + reach) continue;
      const at = crossing(other, p, { x: now.x1, y: now.y1 }, { x: now.x2, y: now.y2 });
      if (at) return at;
    }
    return p;
  };
  const a = end({ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 });
  const b = end({ x: s.x2, y: s.y2 }, { x: s.x1, y: s.y1 });
  return { ...s, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
}

/** Carry out rev B on the plan, in one undo step. */
export function applyPlanRevision(opts: ApplyRevisionOptions): RevisionResult {
  return transaction(opts.undoLabel, () => apply(opts));
}

function apply(opts: ApplyRevisionOptions): RevisionResult {
  const store = useFloorMapStore.getState();
  const planId = store.currentPlanId || null;
  const label = opts.undoLabel;
  let revision = planRevision(opts.drawingId, opts.incoming, store.shapes, planId);
  let fit: Fit = revision.fit;
  if (opts.scale === 'old' && revision.scaleFactor) {
    const f = revision.scaleFactor;
    const walls = oldParts(store.shapes, opts.drawingId, planId).walls;
    const about = walls.length ? { x: lineOf(walls[0]).x1, y: lineOf(walls[0]).y1 } : { x: 0, y: 0 };
    scaleDrawing(opts.drawingId, planId, f, about, label);
    fit = fitAfterScalingOld(fit, f, about);
    const after = useFloorMapStore.getState().shapes;
    const { oldWalls, oldOpenings } = oldParts(after, opts.drawingId, planId);
    revision = { ...revision, fit, diff: diffPlanRevision(oldWalls, oldOpenings, opts.incoming.walls, opts.incoming.openings, fit, mmToWorld(1)) };
  }
  const { diff, rev } = revision;
  const importId = `vector-import-${Date.now()}`;
  const importName = opts.importName;
  const origin: DrawingOrigin = { drawingId: opts.drawingId, kind: 'plan', rev };
  const tag = { importId, importName };
  const shapes = useFloorMapStore.getState().shapes;
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const before = new Set(shapes.map((s) => s.id));
  const patches: Patch[] = [];

  // New rooms first: the reconciler then adopts the loop around each for it, with rev B's name.
  const addedRoomIds: string[] = [];
  for (const i of revision.roomsAdded) {
    const r = opts.incoming.rooms[i];
    const id = uuidv4();
    addedRoomIds.push(id);
    patches.push({
      op: 'add',
      shape: {
        id,
        type: 'room',
        planId: planId ?? undefined,
        coordinates: { points: r.points.map((p) => placePoint(p, fit)) },
        name: r.name,
        area: r.areaM2,
        zIndex: -10,
        metadata: { source: 'vector-pdf', ...tag, origin, ...(r.balcony ? { roomType: 'balcony' } : {}), ...(r.unnamed ? { importUnnamed: true } : {}) },
      },
    });
  }

  // A new wall rev B draws up to a wall the user moved meets that wall where it stands now, not where
  // rev A drew it (blind review 21 okt: FÖRRÅD stopped at the old line, a 690 mm strip of floor beside it).
  const kept = new Set(diff.walls.kept);
  const handMoved = oldParts(shapes, opts.drawingId, planId).oldWalls.filter((w) => kept.has(w.id) && byId.has(w.id));
  for (const n of [...diff.walls.added, ...diff.walls.moved.map((m) => m.n)]) {
    diff.placed[n] = seatOn(diff.placed[n], handMoved.map((w) => ({ was: w.as, now: lineOf(byId.get(w.id)!) })));
  }

  const touched = new Set<string>();
  const wallIdOf = new Map<number, string>(diff.hostOf);
  for (const { id, n } of diff.walls.moved) {
    const s = diff.placed[n];
    const wall = byId.get(id)!;
    touched.add(id);
    patches.push(
      makeUpdatePatch(wall, {
        coordinates: { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 },
        thicknessMM: s.thicknessMM,
        metadata: { ...wall.metadata, ...tag, origin, readAs: s, lengthMM: Math.round(worldToMm(Math.hypot(s.x2 - s.x1, s.y2 - s.y1))) },
      }),
    );
  }
  for (const { id, n } of diff.walls.same) {
    const wall = byId.get(id)!;
    touched.add(id);
    patches.push(makeUpdatePatch(wall, { metadata: { ...wall.metadata, ...tag, origin, readAs: diff.placed[n] } }));
  }
  for (const n of diff.walls.added) {
    // The rest of a wall the user moved, cut where a new wall meets it: the user's wall already runs there.
    const of = diff.split.pieceOf.get(n);
    if (of && kept.has(of)) {
      wallIdOf.set(n, of);
      continue;
    }
    const s = diff.placed[n];
    const railing = !!opts.incoming.walls[n].railing;
    const id = uuidv4();
    wallIdOf.set(n, id);
    touched.add(id);
    patches.push({
      op: 'add',
      shape: {
        id,
        type: 'wall',
        planId: planId ?? undefined,
        coordinates: { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 },
        thicknessMM: s.thicknessMM,
        heightMM: railing ? RAILING_HEIGHT_MM : WALL_HEIGHT_MM,
        strokeColor: '#374151',
        metadata: {
          lengthMM: Math.round(worldToMm(Math.hypot(s.x2 - s.x1, s.y2 - s.y1))),
          ...tag,
          origin,
          readAs: s,
          ...(railing ? { wallKind: 'railing' } : {}),
        },
      },
    });
  }
  // The rest of the drawing joins rev B's import (one entry under Visning, one group for "Ange ett mått");
  // what the user changed keeps saying which revision it came from.
  const handled = new Set([...touched, ...diff.walls.removed, ...diff.openings.removed, ...diff.openings.same.map((m) => m.id), ...diff.openings.moved.map((m) => m.id)]);
  let oldUnderlay: FloorMapShape | null = null;
  for (const s of shapes) {
    if (handled.has(s.id) || !ofDrawing(s, opts.drawingId, planId)) continue;
    if (s.type === 'image' && opts.underlay) {
      oldUnderlay = s;
      continue;
    }
    const kept = diff.walls.kept.includes(s.id) || diff.openings.kept.includes(s.id);
    const keepOrigin = kept || s.type !== 'room';
    patches.push(makeUpdatePatch(s, { metadata: { ...s.metadata, ...tag, origin: keepOrigin ? originOf(s)! : origin } }));
  }
  if (oldUnderlay) patches.push({ op: 'remove', shape: oldUnderlay });
  if (opts.underlay) {
    const u = opts.underlay;
    const corner = placePoint({ x: 0, y: 0 }, fit);
    patches.push({
      op: 'add',
      shape: {
        id: uuidv4(),
        type: 'image',
        planId: planId ?? undefined,
        coordinates: { x: corner.x, y: corner.y, width: fit.k * mmToWorld(u.pageWidthPt * u.mmPerPt), height: fit.k * mmToWorld(u.pageHeightPt * u.mmPerPt) },
        imageUrl: u.storagePath,
        imageOpacity: 0.2,
        locked: true,
        zIndex: oldUnderlay?.zIndex ?? Math.min(-100, ...shapes.map((s) => (s.zIndex ?? 0) - 1)),
        name: u.name,
        metadata: { source: 'vector-pdf', ...tag, origin, scaleCalibrated: true },
      },
    });
  }
  commit(label, patches);

  const gone = [...diff.walls.removed, ...diff.openings.removed];
  if (gone.length) execute('shape.delete', { ids: gone, confirmed: true });

  // Openings ride their walls: each at rev B's place on the wall it hangs on now.
  const now = () => new Map(useFloorMapStore.getState().shapes.map((s) => [s.id, s]));
  let live = now();
  const middleOf = (i: number) => {
    const o = opts.incoming.openings[i];
    const s = diff.placed[o.wall];
    const t = diff.flipped.has(o.wall) ? 1 - o.t : o.t;
    return { x: s.x1 + (s.x2 - s.x1) * t, y: s.y1 + (s.y2 - s.y1) * t };
  };
  const changes: { id: string; updates: Partial<FloorMapShape> }[] = [];
  for (const { id, n } of [...diff.openings.same, ...diff.openings.moved]) {
    const o = opts.incoming.openings[n];
    const host = live.get(wallIdOf.get(o.wall) ?? '') ?? live.get(live.get(id)?.parentWallId ?? '');
    const opening = live.get(id);
    if (!host || !opening) continue;
    const at = middleOf(n);
    touched.add(id);
    changes.push({
      id,
      updates: {
        parentWallId: host.id,
        positionOnWall: project(at, lineOf(host)),
        openingKind: o.kind as FloorMapShape['openingKind'],
        metadata: { ...opening.metadata, widthMM: o.widthMM, ...tag, origin, readAs: { ...at, widthMM: o.widthMM, kind: o.kind } },
      },
    });
  }
  if (changes.length) execute('shapes.update', { label, changes });
  let doorsAdded = 0;
  for (const n of diff.openings.added) {
    const o = opts.incoming.openings[n];
    const host = live.get(wallIdOf.get(o.wall) ?? '');
    if (!host) continue;
    const at = middleOf(n);
    const turned = diff.flipped.has(o.wall);
    const swing =
      o.hingeAtStart !== undefined && o.swingsLeft !== undefined && (o.kind === 'door' || o.kind === 'balcony_door')
        ? { openingDirection: (o.hingeAtStart !== turned ? 'left' : 'right') as 'left' | 'right', swingSide: (o.swingsLeft !== turned ? 'left' : 'right') as 'left' | 'right' }
        : undefined;
    const added = execute('opening.add', { wallId: host.id, t: project(at, lineOf(host)), kind: o.kind as NonNullable<FloorMapShape['openingKind']>, widthMM: o.widthMM, importId, swing });
    if (!added) continue;
    doorsAdded++;
    touched.add(added.id);
    execute('shape.update', { id: added.id, updates: { metadata: { ...added.metadata, importName, origin, readAs: { ...at, widthMM: o.widthMM, kind: o.kind } } } });
  }

  // The import's own tidying, as after rev A: a wall read twice is one, slips close.
  tidyImport(importId);
  live = now();
  const drawingRooms = [...live.values()].filter((s) => s.type === 'room' && ofDrawing(s, opts.drawingId, planId)).map((s) => s.id);
  closeImportGaps(drawingRooms, planId);
  // A loop rev B closed that no room held: rev B's name for it when it has one, else asked for.
  const named = opts.incoming.rooms.filter((r) => !r.unnamed).map((r) => ({ name: r.name, points: r.points.map((p) => placePoint(p, fit)) }));
  for (const shape of useFloorMapStore.getState().shapes) {
    if (shape.type !== 'room' || before.has(shape.id) || addedRoomIds.includes(shape.id) || !shape.metadata?.needsNaming) continue;
    const pts = (shape.coordinates as PolygonCoordinates).points ?? [];
    const read = pts.length ? named.find((r) => inside(centroid(pts), r.points)) : undefined;
    const asks = !read && (shape.area ?? 0) >= ASK_ROOM_M2;
    execute('shape.update', {
      id: shape.id,
      updates: { ...(read ? { name: read.name } : {}), metadata: { ...shape.metadata, needsNaming: undefined, ...tag, origin, ...(asks ? { importUnnamed: true } : {}) } },
    });
  }
  stampAsDrawn(new Set([...touched].filter((id) => !diff.walls.kept.includes(id) && !diff.openings.kept.includes(id))), label);

  const counts = changeCounts(diff);
  return {
    moved: counts.moved,
    added: counts.added,
    removed: counts.removed,
    kept: counts.kept,
    doorsMoved: counts.openingsMoved,
    doorsAdded,
    doorsRemoved: counts.openingsRemoved,
    roomsAdded: addedRoomIds.length,
  };
}
