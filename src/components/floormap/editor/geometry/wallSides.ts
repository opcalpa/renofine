/**
 * A wall has two faces, and each can be finished on its own: the kitchen side
 * tiled to 2 050 mm with paint above, the hall side just painted. The finish
 * lives on the wall shape (`sides.front` / `sides.back`); "front" is the side
 * the wall's normal (-uy, ux) points to — the same convention the 3D wall
 * faces and the elevation view's side test use.
 *
 * The room on each side is read from the plan, never stored: when the rooms
 * are redrawn the labels follow. A face two rooms share (the bar of a T) has a
 * part per room (faceRooms), and a room may have its own finish on its part
 * (`byRoom`, Carl 27 okt: "en väggsida som vetter mot två rum ska kunna ha ett
 * band per rum"). Read a face's finish with sideFinish, write it with
 * withSideFinish: they know the parts.
 */

import type { FloorMapShape, RoomFaceFinish, WallSideFinish } from '../../types';
import { pointInPolygon } from './pointInPolygon';
import { mmToWorld, worldToMm } from '../core/units';
import { paintLabel } from '@/lib/paintColour';

export type WallSideKey = 'front' | 'back';

export const WALL_SIDE_KEYS: WallSideKey[] = ['front', 'back'];

/** Lower-band materials with their usual height, colour and wall-view pattern. */
export const WALL_BAND_MATERIALS: {
  value: NonNullable<WallSideFinish['lower']>['material'];
  labelKey: string;
  fallback: string;
  heightMM: number;
  color: string;
  pattern: 'tileGrid' | 'largeTile' | 'speckle' | null;
}[] = [
  { value: 'tile', labelKey: 'wallDetails.band.tile', fallback: 'Kakel', heightMM: 2050, color: '#f4f3ef', pattern: 'tileGrid' },
  { value: 'mosaic', labelKey: 'wallDetails.band.mosaic', fallback: 'Mosaik', heightMM: 2050, color: '#e4e9ec', pattern: 'tileGrid' },
  { value: 'stone', labelKey: 'wallDetails.band.stone', fallback: 'Natursten', heightMM: 2050, color: '#d9d4cc', pattern: 'largeTile' },
  { value: 'panel', labelKey: 'wallDetails.band.panel', fallback: 'Panel', heightMM: 1200, color: '#ece7dd', pattern: null },
  { value: 'concrete', labelKey: 'wallDetails.band.concrete', fallback: 'Betong', heightMM: 2050, color: '#d6d3cf', pattern: 'speckle' },
];

export function bandMaterial(material: string | undefined) {
  return WALL_BAND_MATERIALS.find((m) => m.value === material) ?? null;
}

type Line = { x1: number; y1: number; x2: number; y2: number };

function lineOf(wall: FloorMapShape): Line | null {
  const c = wall.coordinates as Line;
  return typeof c?.x1 === 'number' ? c : null;
}

/** Which face of the wall a plan point is on. */
export function wallSideOf(wall: FloorMapShape, p: { x: number; y: number }): WallSideKey {
  const c = lineOf(wall);
  if (!c) return 'front';
  const ux = c.x2 - c.x1;
  const uy = c.y2 - c.y1;
  return (p.x - c.x1) * -uy + (p.y - c.y1) * ux >= 0 ? 'front' : 'back';
}

/**
 * The room on each face: the smallest room polygon that contains a point just
 * off the face (a quarter, half and three quarters along, so a wall that only
 * partly borders a room still finds it).
 */
export function roomsBesideWall(
  wall: FloorMapShape,
  shapes: FloorMapShape[],
  planId: string | null,
  at: number[] = [0.25, 0.5, 0.75]
): Record<WallSideKey, FloorMapShape | null> {
  const c = lineOf(wall);
  if (!c) return { front: null, back: null };
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (L === 0) return { front: null, back: null };
  const ux = (c.x2 - c.x1) / L;
  const uy = (c.y2 - c.y1) / L;
  const offset = mmToWorld((wall.thicknessMM ?? 100) / 2 + 100);
  const rooms = shapes
    .filter((s) => s.type === 'room' && (!planId || !s.planId || s.planId === planId))
    .map((room) => ({ room, points: (room.coordinates as { points?: { x: number; y: number }[] }).points ?? [] }))
    .filter((r) => r.points.length >= 3)
    .map((r) => ({ ...r, area: Math.abs(r.points.reduce((a, p, i, pts) => a + (pts[(i + 1) % pts.length].x + p.x) * (pts[(i + 1) % pts.length].y - p.y), 0) / 2) }));
  const find = (sign: number) => {
    const samples = at.map((t) => ({
      x: c.x1 + ux * L * t + -uy * offset * sign,
      y: c.y1 + uy * L * t + ux * offset * sign,
    }));
    let best: { room: FloorMapShape; area: number } | null = null;
    for (const r of rooms) {
      if (best && r.area >= best.area) continue;
      if (samples.some((p) => pointInPolygon(p, r.points))) best = r;
    }
    return best?.room ?? null;
  };
  return { front: find(1), back: find(-1) };
}

/**
 * The room on each side of a door or window: read where it sits on the wall, not along the whole wall. A long wall
 * borders several rooms (the kitchen and the bathroom on one side, the hall and the bedroom on the other): the kitchen
 * door said "Hall / Badrum" (provlistan 8 dec).
 */
export function roomsBesideOpening(opening: FloorMapShape, shapes: FloorMapShape[]): Record<WallSideKey, FloorMapShape | null> {
  const wall = shapes.find((s) => s.id === opening.parentWallId);
  if (!wall) return { front: null, back: null };
  return roomsBesideWall(wall, shapes, wall.planId ?? null, [opening.positionOnWall ?? 0.5]);
}

/**
 * The paint colour that shows on a face, in the room it is seen from: the room's part of the face, else the face's own,
 * else the room's wall colour. One rule for the plan, the wall view and 3D (en sanning per sak, steg 2).
 */
export function wallFaceColor(wall: FloorMapShape, side: WallSideKey, room: FloorMapShape | null): string | null {
  return sideFinish(wall, side, room?.id)?.color ?? room?.wallSurfaceColor ?? null;
}

/** The sides' paint codes as one line ("NCS S 0502-Y · Alcro / NCS S 1002-Y"), or null. */
export function sidesPaintLine(sides: FloorMapShape['sides']): string | null {
  const labels = [
    ...new Set(
      WALL_SIDE_KEYS.flatMap((k) => [sides?.[k]?.paint, ...Object.values(sides?.[k]?.byRoom ?? {}).map((f) => f.paint)])
        .map((paint) => paintLabel(paint))
        .filter(Boolean)
    ),
  ];
  return labels.length ? labels.join(' / ') : null;
}

/** Room polygons on the plan with their area: the smallest one holding a point is the room there. */
function roomAreas(shapes: FloorMapShape[], planId: string | null) {
  return shapes
    .filter((s) => s.type === 'room' && (!planId || !s.planId || s.planId === planId) && !s.metadata?.detached)
    .map((room) => ({ room, points: (room.coordinates as { points?: { x: number; y: number }[] }).points ?? [] }))
    .filter((r) => r.points.length >= 3)
    .map((r) => ({ ...r, area: Math.abs(r.points.reduce((a, p, i, pts) => a + (pts[(i + 1) % pts.length].x + p.x) * (pts[(i + 1) % pts.length].y - p.y), 0) / 2) }));
}

/** One room's part of a face, as fractions along the wall (0 at its start). */
export interface FaceRoom {
  room: FloorMapShape;
  from: number;
  to: number;
}

/** A face is read every this far along it. */
const FACE_STEP_MM = 100;
/** A room along less of a face than this is a corner's slip, not a part of it. */
const FACE_PART_MIN_MM = 250;

/**
 * The rooms along one face of a wall, in order from its start: one for most walls, two or more
 * for the bar of a T. Read just off the face, every 100 mm.
 */
export function faceRooms(wall: FloorMapShape, side: WallSideKey, shapes: FloorMapShape[], planId: string | null): FaceRoom[] {
  const c = lineOf(wall);
  if (!c) return [];
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (L === 0) return [];
  const ux = (c.x2 - c.x1) / L, uy = (c.y2 - c.y1) / L;
  const sign = side === 'front' ? 1 : -1;
  const offset = mmToWorld((wall.thicknessMM ?? 100) / 2 + 100);
  const rooms = roomAreas(shapes, planId);
  const steps = Math.max(2, Math.min(200, Math.ceil(worldToMm(L) / FACE_STEP_MM)));
  const at = (t: number) => {
    const p = { x: c.x1 + ux * L * t + -uy * offset * sign, y: c.y1 + uy * L * t + ux * offset * sign };
    let best: (typeof rooms)[number] | null = null;
    for (const r of rooms) if ((!best || r.area < best.area) && pointInPolygon(p, r.points)) best = r;
    return best?.room ?? null;
  };
  const parts: FaceRoom[] = [];
  for (let i = 0; i < steps; i++) {
    const room = at((i + 0.5) / steps);
    const last = parts[parts.length - 1];
    if (room && last?.room.id === room.id) last.to = (i + 1) / steps;
    else if (room) parts.push({ room, from: i / steps, to: (i + 1) / steps });
  }
  // The samples find which room; the room's own corners say where (kodgranskning 9 dec): a part ends at the
  // nearest corner of its room that lies on this face, within a step and a half, so "mot Sovrum · 2 689 mm" is the
  // room's inside, not a 100 mm step.
  const reach = mmToWorld((wall.thicknessMM ?? 100) / 2 + 200);
  const snapTo = (room: FloorMapShape, t: number): number => {
    const pts = rooms.find((r) => r.room.id === room.id)?.points ?? [];
    let best = t;
    let gap = 1.5 / steps;
    for (const p of pts) {
      const across = ((p.x - c.x1) * -uy + (p.y - c.y1) * ux) * sign;
      if (across < 0 || across > reach) continue;
      const along = ((p.x - c.x1) * ux + (p.y - c.y1) * uy) / L;
      if (Math.abs(along - t) < gap) [best, gap] = [Math.min(1, Math.max(0, along)), Math.abs(along - t)];
    }
    return best;
  };
  for (const p of parts) [p.from, p.to] = [snapTo(p.room, p.from), snapTo(p.room, p.to)];
  const minT = FACE_PART_MIN_MM / worldToMm(L);
  const kept = parts.filter((p) => p.to - p.from >= minT);
  // A part dropped as a slip between two of the same room joins them.
  return kept.reduce<FaceRoom[]>((out, p) => {
    const last = out[out.length - 1];
    if (last?.room.id === p.room.id) last.to = p.to;
    else out.push({ ...p });
    return out;
  }, []);
}

/**
 * The room a face is read toward, chosen over the whole face (the longest part), never from samples: three
 * samples at ¼ ½ ¾ named Kök for a wall along Kök, Hall and Vardagsrum (beslut 4 nov § 3). `several` = more than
 * one room lies along the face, so a figure for the whole face names none of them.
 */
export function roomAlongFace(
  wall: FloorMapShape,
  side: WallSideKey,
  shapes: FloorMapShape[],
  planId: string | null
): { room: FloorMapShape; several: boolean } | null {
  const parts = faceRooms(wall, side, shapes, planId);
  if (parts.length === 0) return null;
  const longest = parts.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
  return { room: longest.room, several: parts.length > 1 };
}

/**
 * How much of a face lies in one room (mm), measured along the room's own outline where it runs on the face:
 * what the tape gives standing in that room. Null when the room does not touch the face.
 */
export function faceLengthInRoomMm(wall: FloorMapShape, side: WallSideKey, room: FloorMapShape): number | null {
  const c = lineOf(wall);
  const pts = (room.coordinates as { points?: { x: number; y: number }[] }).points ?? [];
  if (!c || pts.length < 3) return null;
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (L === 0) return null;
  const ux = (c.x2 - c.x1) / L, uy = (c.y2 - c.y1) / L;
  const sign = side === 'front' ? 1 : -1;
  const half = mmToWorld((wall.thicknessMM ?? 100) / 2);
  // The face line: the centre line moved half the thickness toward this side.
  const ox = c.x1 + -uy * half * sign, oy = c.y1 + ux * half * sign;
  const tol = mmToWorld(20);
  const along = (p: { x: number; y: number }) => (p.x - ox) * ux + (p.y - oy) * uy;
  const off = (p: { x: number; y: number }) => Math.abs((p.x - ox) * -uy + (p.y - oy) * ux);
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    if (off(p) > tol || off(q) > tol) continue;
    const a = Math.max(Math.min(along(p), along(q)), -half * 2);
    const b = Math.min(Math.max(along(p), along(q)), L + half * 2);
    if (b > a) total += b - a;
  }
  return total > 0 ? Math.round(worldToMm(total)) : null;
}

/** The finish on a face where it meets this room: the room's own on a shared face, else the face's. */
export function sideFinish(wall: FloorMapShape, side: WallSideKey, roomId?: string | null): WallSideFinish | undefined {
  const face = wall.sides?.[side];
  const own = roomId ? face?.byRoom?.[roomId] : undefined;
  if (own) return { ...own, noSkirting: face?.noSkirting };
  if (!face?.byRoom) return face;
  const { byRoom: _byRoom, ...rest } = face;
  return rest;
}

const emptyFinish = (f: RoomFaceFinish | WallSideFinish | undefined) => !f || (!f.color && !f.lower && !f.paint && !('noSkirting' in f && f.noSkirting));

/**
 * The wall's sides with one face's finish changed. On a face two rooms share, a room given gets its
 * own finish there (the other keeps the face's); otherwise the face's own changes.
 */
export function withSideFinish(
  wall: FloorMapShape,
  side: WallSideKey,
  patch: Partial<WallSideFinish>,
  roomId?: string | null,
): FloorMapShape['sides'] {
  const face = wall.sides?.[side];
  if (roomId) {
    const { noSkirting, ...finish } = patch;
    const own: RoomFaceFinish = { ...(face?.byRoom?.[roomId] ?? pick(sideFinish(wall, side))), ...finish };
    const byRoom = { ...face?.byRoom };
    if (emptyFinish(own)) delete byRoom[roomId];
    else byRoom[roomId] = own;
    const next: WallSideFinish = { ...face, ...(noSkirting !== undefined ? { noSkirting } : {}), byRoom: Object.keys(byRoom).length ? byRoom : undefined };
    if (!next.byRoom) delete next.byRoom;
    return { ...wall.sides, [side]: emptyFinish(next) && !next.byRoom ? undefined : next };
  }
  const next: WallSideFinish = { ...face, ...patch };
  return { ...wall.sides, [side]: emptyFinish(next) && !next.byRoom ? undefined : next };
}

const pick = (f: WallSideFinish | undefined): RoomFaceFinish => ({
  ...(f?.color !== undefined ? { color: f.color } : {}),
  ...(f?.paint !== undefined ? { paint: f.paint } : {}),
  ...(f?.lower !== undefined ? { lower: f.lower } : {}),
});

/** The room to write a finish for: the room when the face is shared and it has a part, else none (the face's own). */
export function partRoomId(wall: FloorMapShape, side: WallSideKey, roomId: string | null | undefined, shapes: FloorMapShape[], planId: string | null): string | null {
  if (!roomId) return null;
  const parts = faceRooms(wall, side, shapes, planId);
  return parts.length > 1 && parts.some((p) => p.room.id === roomId) ? roomId : null;
}
