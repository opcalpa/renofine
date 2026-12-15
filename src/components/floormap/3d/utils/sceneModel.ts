/**
 * Scene model for the 3D view — turns plan shapes (already in mm) into what
 * the meshes draw: wall pieces around openings, per-side wall finishes,
 * resolved openings and the plan's bounding box for camera framing.
 *
 * Plan (x, y) maps to Three.js (x, elevation, y) — see floorPlanToThreeJS.
 */

import type { FloorMapShape, LineCoordinates, PolygonCoordinates } from '../../types';
import { pointInPolygon } from '../../utils/roomItemLink';
import { bandMaterial, sideFinish, type FaceRoom } from '../../editor/geometry/wallSides';
import { nicheOf, openingHeights, openingWidthMM, transomOf, windowGlassOf, type WindowGlass } from '../../editor/geometry/openingGeometry';
import { wallTopOf } from '../../editor/geometry/wallTop';
import { trimSides } from '../../editor/geometry/openingTrim';
import { wallEndShifts, type WallEndShift } from './wallJunctions';
import { washRoomColor } from '../../editor/render/roomTone';
import type { WallBend } from './wallBends';
import type { SceneObject } from './sceneObjects';
import { fireplaceForm } from './fireplaceForm';
import { parseFireplaceLook } from '../../objectLibrary/grammar/buildingRules';

export const DEFAULT_WALL_HEIGHT_MM = 2400;
export const DEFAULT_WALL_THICKNESS_MM = 150;
/** A wall face with no colour of its own or its room's. */
export const NEUTRAL_WALL = '#f3f1ed';
const NEUTRAL_FLOOR = '#e8e4df';


export type OpeningKind = 'door' | 'window' | 'balcony_door' | 'sliding' | 'passage' | 'niche';

interface Point {
  x: number;
  y: number;
}

export interface SceneBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export interface ResolvedOpening {
  id: string;
  kind: OpeningKind;
  wallId: string | null;
  start: Point;
  end: Point;
  bottom: number;
  top: number;
  thickness: number;
  /** A niche: recess depth (mm) and the face it opens on (1 = the wall's normal side). */
  niche?: { depthMM: number; side: 1 | -1 };
  /** The window's glass when not clear: wired (armerat, the hall's inner window) or frosted. */
  glass?: WindowGlass;
  /**
   * A door's leaf, as the plan draws it (dom 6 dec: the leaf is closed in 3D, its swing drawn on the floor when the
   * door is selected): hinged at the start or the end, opening to the wall's normal side (1) or the other (-1).
   */
  leaf?: { hingeAtStart: boolean; side: 1 | -1 };
  /**
   * An överljus (Carl 15 dec): glass over the door from its top up to `top`, mm from the floor. The wall is cut to
   * there, and the door keeps its own `top`.
   */
  transom?: { top: number };
  /** Fodret per wall side (dom 8 dec § 3): a flat strip at its width round the opening; the side's own colour. */
  trim?: { front?: { widthMM: number; color: string | null }; back?: { widthMM: number; color: string | null } };
}

export interface WallPiece {
  start: number;
  end: number;
  bottom: number;
  top: number;
  /** What is left of the wall behind a niche: its thickness and its offset from the centre line (local z). */
  thickness?: number;
  offset?: number;
}

/** A stretch of the wall (mm along it) whose faces look into the same rooms. */
export interface WallRun {
  start: number;
  end: number;
  frontColor: string;
  backColor: string;
  frontBand?: Band3D;
  backBand?: Band3D;
}

/** A lower band in 3D: its top, colour, and the joint spacing of its tiles (none for panel or concrete), mm. */
export interface Band3D {
  top: number;
  color: string;
  joint?: number;
}

/** Faces are read every this far along a wall for the room on each side. */
const RUN_STEP_MM = 100;

export interface WallRenderData {
  pieces: WallPiece[];
  /** Colour of the face on the wall's normal side (-uy, ux). */
  frontColor: string;
  backColor: string;
  /** Lower band on a face (tiles to 2 050 mm): its top and colour. */
  frontBand?: Band3D;
  backBand?: Band3D;
  /** An end face that fills a corner, in the colour of the face it continues (else the edge tone). */
  startCap?: string;
  endCap?: string;
  /** Rounded corners: the wall's half of each bend, drawn as a curved solid where the straight pieces stop. */
  bends?: WallBend[];
  /** A face two rooms share (the bar of a T), split along the wall: each part in its room's finish (Carl 27 okt). */
  runs?: WallRun[];
}

function isCssColor(value: string | null | undefined): value is string {
  return !!value && (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) || /^rgba?\(/i.test(value));
}

/**
 * An rgba() room colour as it reads in 2D (composited over white), so a
 * translucent plan tint becomes the same pale tone in 3D instead of a
 * saturated opaque fill.
 */
export function flattenTint(color: string | null | undefined): string | null {
  if (!isCssColor(color)) return null;
  const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (!m) return color;
  const alpha = m[4] === undefined ? 1 : parseFloat(m[4]);
  const mix = (c: string) => Math.round(parseInt(c, 10) * alpha + 255 * (1 - alpha));
  return `rgb(${mix(m[1])}, ${mix(m[2])}, ${mix(m[3])})`;
}

/**
 * Floor colour: the room's finish tint (same as 2D), else its plan tint washed the way the plan
 * washes it. A plain hex colour went straight through and a room that reads pale blue on the plan
 * stood saturated blue in 3D.
 */
export function floorColor(room: FloorMapShape): string {
  return room.surfaceTint || flattenTint(washRoomColor(room.color)) || NEUTRAL_FLOOR;
}

function lineCoords(shape: FloorMapShape): LineCoordinates | null {
  const c = shape.coordinates as LineCoordinates | undefined;
  return c && typeof c.x1 === 'number' ? c : null;
}

function polygonPoints(shape: FloorMapShape): Point[] | null {
  const c = shape.coordinates as PolygonCoordinates | undefined;
  return c?.points && c.points.length >= 3 ? c.points : null;
}

function polygonArea(points: Point[]): number {
  let area = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    area += (points[j].x + points[i].x) * (points[j].y - points[i].y);
  }
  return Math.abs(area / 2);
}

/**
 * Where walk mode stands you: the middle of the room you were looking at (the
 * orbit target), or of the largest room when the target is outside every room.
 * The middle of the plan's bounding box is often inside a wall.
 */
export function walkStartPoint(target: Point, rooms: FloorMapShape[]): Point | null {
  const polys = rooms.map(polygonPoints).filter((p): p is Point[] => !!p && p.length >= 3);
  if (polys.length === 0) return null;
  const area = (pts: Point[]) =>
    Math.abs(pts.reduce((s, p, i) => s + p.x * pts[(i + 1) % pts.length].y - pts[(i + 1) % pts.length].x * p.y, 0)) / 2;
  const room = polys.find((p) => insidePolygon(target, p)) ?? polys.reduce((a, b) => (area(b) > area(a) ? b : a));
  let cx = 0, cy = 0, a2 = 0;
  room.forEach((p, i) => {
    const q = room[(i + 1) % room.length];
    const cross = p.x * q.y - q.x * p.y;
    a2 += cross;
    cx += (p.x + q.x) * cross;
    cy += (p.y + q.y) * cross;
  });
  const centroid = a2 ? { x: cx / (3 * a2), y: cy / (3 * a2) } : room[0];
  // An L-shaped room's centroid can fall outside it: then stay at the target.
  return insidePolygon(centroid, room) ? centroid : insidePolygon(target, room) ? target : room[0];
}

/**
 * The room "Gå runt" starts in: the room you selected, or the one the selected thing stands in,
 * else the plan's first room. Not the room the orbit camera happened to look at: after the
 * framing that was the middle of the plan, so walking always began in the living room (våg 4).
 */
export function walkRoomOf(
  selectedIds: string[],
  rooms: FloorMapShape[],
  things: { id: string; x: number; y: number }[],
  /** False: null when nothing selected points at a room, instead of the plan's first room. */
  fallback = true,
): FloorMapShape | null {
  for (const id of selectedIds) {
    const room = rooms.find((r) => r.id === id);
    if (room) return room;
    const thing = things.find((t) => t.id === id);
    const inRoom = thing && rooms.find((r) => {
      const pts = polygonPoints(r);
      return !!pts && insidePolygon(thing, pts);
    });
    if (inRoom) return inRoom;
  }
  return fallback ? rooms.find((r) => polygonPoints(r)) ?? null : null;
}

function insidePolygon(pt: Point, poly: Point[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

export function getSceneBounds(
  walls: FloorMapShape[],
  rooms: FloorMapShape[],
  extraPoints: Point[] = []
): SceneBounds | null {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  let maxY = 0;
  const add = (p: Point) => {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.y);
    maxZ = Math.max(maxZ, p.y);
  };
  for (const wall of walls) {
    const c = lineCoords(wall);
    if (!c) continue;
    add({ x: c.x1, y: c.y1 });
    add({ x: c.x2, y: c.y2 });
    maxY = Math.max(maxY, wall.heightMM || DEFAULT_WALL_HEIGHT_MM);
  }
  for (const room of rooms) polygonPoints(room)?.forEach(add);
  extraPoints.forEach(add);
  if (minX === Infinity) return null;
  return { minX, maxX, minZ, maxZ, maxY: maxY || DEFAULT_WALL_HEIGHT_MM };
}

/** The same hinge and side as `doorLeaf` draws on the plan. */
function leafOf(direction: 'left' | 'right' | undefined, swingSide: unknown): { hingeAtStart: boolean; side: 1 | -1 } {
  const flip = direction === 'right' ? -1 : 1;
  const side = swingSide === 'left' ? 1 : swingSide === 'right' ? -1 : flip;
  return { hingeAtStart: flip === 1, side };
}

function openingKind(shape: FloorMapShape): OpeningKind {
  if (shape.openingKind) return shape.openingKind;
  if (shape.type === 'window_line') return 'window';
  if (shape.type === 'sliding_door_line') return 'sliding';
  if (shape.type === 'door_line' || shape.type === 'door') return 'door';
  return 'passage';
}

interface WallFrame {
  a: Point;
  u: Point;
  length: number;
  thickness: number;
  height: number;
}

function frameOf(wall: FloorMapShape): WallFrame | null {
  const c = lineCoords(wall);
  if (!c) return null;
  const length = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (length === 0) return null;
  return {
    a: { x: c.x1, y: c.y1 },
    u: { x: (c.x2 - c.x1) / length, y: (c.y2 - c.y1) / length },
    length,
    thickness: wall.thicknessMM || DEFAULT_WALL_THICKNESS_MM,
    height: wall.heightMM || DEFAULT_WALL_HEIGHT_MM,
  };
}

function project(p: Point, f: WallFrame): { along: number; offset: number } {
  const rx = p.x - f.a.x;
  const ry = p.y - f.a.y;
  return { along: rx * f.u.x + ry * f.u.y, offset: Math.abs(-rx * f.u.y + ry * f.u.x) };
}

function at(f: WallFrame, along: number): Point {
  return { x: f.a.x + f.u.x * along, y: f.a.y + f.u.y * along };
}

/**
 * Every door/window/passage with its host wall and vertical extent. v2
 * openings are placed from positionOnWall + widthMM (authoritative); legacy
 * line openings are matched to the wall their centerline lies on.
 */
export function resolveOpenings(openings: FloorMapShape[], walls: FloorMapShape[], shapes: FloorMapShape[] = [...walls, ...openings]): ResolvedOpening[] {
  const frames = new Map<string, WallFrame>();
  for (const wall of walls) {
    const f = frameOf(wall);
    if (f) frames.set(wall.id, f);
  }
  const result: ResolvedOpening[] = [];
  for (const opening of openings) {
    const kind = openingKind(opening);
    const meta = opening.metadata ?? {};
    const hostId = opening.parentWallId ?? opening.attachedToWall;
    const host = hostId ? frames.get(hostId) : undefined;
    let wallId: string | null = null;
    let start: Point | null = null;
    let end: Point | null = null;

    if (host && hostId && typeof opening.positionOnWall === 'number') {
      const width = Math.min(openingWidthMM(opening, kind), host.length);
      const center = Math.max(width / 2, Math.min(host.length - width / 2, opening.positionOnWall * host.length));
      wallId = hostId;
      start = at(host, center - width / 2);
      end = at(host, center + width / 2);
    } else {
      const c = lineCoords(opening);
      if (!c) continue;
      start = { x: c.x1, y: c.y1 };
      end = { x: c.x2, y: c.y2 };
      let best = Infinity;
      for (const [id, f] of frames) {
        if (hostId && id !== hostId) continue;
        const p1 = project(start, f);
        const p2 = project(end, f);
        const offset = Math.max(p1.offset, p2.offset);
        const overlaps = Math.max(p1.along, p2.along) > 0 && Math.min(p1.along, p2.along) < f.length;
        if (overlaps && offset <= f.thickness / 2 + 60 && offset < best) {
          best = offset;
          wallId = id;
        }
      }
    }

    const hostFrame = wallId ? frames.get(wallId) : undefined;
    const wallHeight = hostFrame?.height ?? DEFAULT_WALL_HEIGHT_MM;
    // Same answer as the plan's panel and the wall view.
    const { heightMM: height, sillMM: bottom } = openingHeights({ openingKind: kind, metadata: meta });
    // The glass over a door goes to the wall's top, the lowest point of it when the top slopes.
    const hostWall = wallId ? walls.find((w) => w.id === wallId) : undefined;
    const ceiling = hostWall ? Math.min(wallHeight, wallTopOf(hostWall).start, wallTopOf(hostWall).end) : wallHeight;
    const transom = transomOf({ openingKind: kind, metadata: meta }, ceiling);
    result.push({
      id: opening.id,
      kind,
      wallId,
      start,
      end,
      bottom,
      top: Math.min(bottom + height, wallHeight),
      thickness: hostFrame?.thickness ?? DEFAULT_WALL_THICKNESS_MM,
      ...(kind === 'niche' ? { niche: nicheOf({ openingKind: kind, metadata: meta }, hostFrame?.thickness)! } : {}),
      ...(windowGlassOf(meta) !== 'clear' ? { glass: windowGlassOf(meta) } : {}),
      ...(kind === 'door' || kind === 'sliding' ? { leaf: leafOf(opening.openingDirection, meta.swingSide) } : {}),
      ...(transom ? { transom: { top: transom.top } } : {}),
      ...trimOf3D(opening, shapes),
    });
  }
  return result;
}

/**
 * The holes open fireplaces make in the walls behind them (dom 12 dec § 1.3), as niches on those walls: from the
 * firebox's sill to its top, as deep as it goes into the wall. Derived each time, never stored, so the hole follows
 * the fireplace and is gone with it. `walls` are the scene's (mm).
 */
export function fireplaceNiches(objects: SceneObject[], walls: FloorMapShape[]): ResolvedOpening[] {
  const out: ResolvedOpening[] = [];
  for (const o of objects) {
    const r = o.recess;
    if (!r || r.intoWallMM < 1) continue;
    const wall = walls.find((w) => w.id === r.wallId);
    const f = wall ? frameOf(wall) : null;
    if (!f) continue;
    const form = fireplaceForm(false, o.width, o.depth, o.height, o.grammarCtx?.fireplace ?? parseFireplaceLook(undefined), r.wallBehindMM);
    out.push({
      id: `recess:${o.id}`,
      kind: 'niche',
      wallId: r.wallId,
      start: at(f, r.fromMM),
      end: at(f, r.toMM),
      bottom: o.bottom + form.openBottom,
      top: Math.min(o.bottom + form.openTop, f.height),
      thickness: f.thickness,
      niche: { depthMM: Math.min(r.intoWallMM, f.thickness - 1), side: r.side },
    });
  }
  return out;
}

function wallColorFallback(wall: FloorMapShape): string {
  if (isCssColor(wall.treatmentColor)) return wall.treatmentColor;
  if (isCssColor(wall.color)) return flattenTint(wall.color) ?? wall.color;
  return NEUTRAL_WALL;
}

/** The smallest room whose polygon contains any of the sample points. */
function roomAt(samples: Point[], rooms: Array<{ room: FloorMapShape; points: Point[]; area: number }>) {
  let best: { room: FloorMapShape; area: number } | null = null;
  for (const entry of rooms) {
    if (best && entry.area >= best.area) continue;
    if (samples.some((p) => pointInPolygon(p, entry.points))) best = entry;
  }
  return best?.room ?? null;
}

/**
 * The pieces cut to where the wall stops at the next wall's face, and run on
 * where it fills a corner (wallJunctions.ts): no two walls overlap.
 */
function fitToJunctions(pieces: WallPiece[], f: WallFrame, shift: WallEndShift): WallPiece[] {
  const lo = shift.start;
  const hi = f.length - shift.end;
  const fitted = pieces
    .map((p) => ({ ...p, start: Math.max(p.start, lo), end: Math.min(p.end, hi) }))
    .filter((p) => p.end > p.start);
  const full = (p: WallPiece) => p.bottom === 0 && p.top === f.height && !p.offset;
  const stretch = (at: number, to: number, start: boolean) => {
    const i = fitted.findIndex((p) => full(p) && (start ? p.start === at : p.end === at));
    if (i >= 0) fitted[i] = start ? { ...fitted[i], start: to } : { ...fitted[i], end: to };
    else fitted.push(start ? { start: to, end: at, bottom: 0, top: f.height } : { start: at, end: to, bottom: 0, top: f.height });
  };
  if (lo < 0) stretch(0, lo, true);
  if (hi > f.length) stretch(f.length, hi, false);
  return fitted;
}

/** The junction shift with each rounded end replaced by its bend's tangent. */
function bentShift(shift: WallEndShift | undefined, bends: WallBend[], length: number): WallEndShift {
  const out: WallEndShift = { ...(shift ?? { start: 0, end: 0 }) };
  for (const b of bends) {
    if (b.end === 'start') {
      out.start = b.along;
      delete out.startFace;
    } else {
      out.end = length - b.along;
      delete out.endFace;
    }
  }
  return out;
}

/**
 * Per wall: the solid pieces left after cutting its openings out, and the
 * colour of each long face — the wall colour of the room on that side.
 */
export function buildWallRenderData(
  walls: FloorMapShape[],
  rooms: FloorMapShape[],
  openings: ResolvedOpening[],
  bends: Map<string, WallBend[]> = new Map(),
  /**
   * The rooms along each face, read the plan's way (faceRooms: over the whole face, to the room's own corners). The
   * scene passes it; without it (unit tests of the shapes alone) the face is read from three samples as before.
   */
  facesOf?: (wallId: string, side: 'front' | 'back') => FaceRoom[] | null
): Map<string, WallRenderData> {
  const roomEntries = rooms
    .map((room) => ({ room, points: polygonPoints(room) }))
    .filter((e): e is { room: FloorMapShape; points: Point[] } => !!e.points)
    .map((e) => ({ ...e, area: polygonArea(e.points) }));
  const shifts = wallEndShifts(
    walls.flatMap((wall) => {
      const c = lineCoords(wall);
      return c ? [{ id: wall.id, ...c, thickness: wall.thicknessMM || DEFAULT_WALL_THICKNESS_MM }] : [];
    })
  );

  const result = new Map<string, WallRenderData>();
  for (const wall of walls) {
    const f = frameOf(wall);
    if (!f) continue;

    const cuts = openings
      .filter((o) => o.wallId === wall.id)
      .map((o) => {
        const a = project(o.start, f).along;
        const b = project(o.end, f).along;
        return {
          start: Math.max(0, Math.min(a, b)),
          end: Math.min(f.length, Math.max(a, b)),
          bottom: o.bottom,
          // An överljus opens the wall above the door up to its glass.
          top: o.transom ? Math.max(o.top, o.transom.top) : o.top,
          niche: o.niche,
        };
      })
      .filter((c) => c.end > c.start)
      .sort((a, b) => a.start - b.start);

    const pieces: WallPiece[] = [];
    let cursor = 0;
    for (const cut of cuts) {
      const start = Math.max(cut.start, cursor);
      if (start > cursor) pieces.push({ start: cursor, end: start, bottom: 0, top: f.height });
      if (cut.end > start) {
        if (cut.bottom > 0) pieces.push({ start, end: cut.end, bottom: 0, top: cut.bottom });
        if (cut.top < f.height) pieces.push({ start, end: cut.end, bottom: cut.top, top: f.height });
        // A niche leaves the wall behind its recess standing, thinner and pushed to the far face.
        if (cut.niche) {
          const rest = f.thickness - cut.niche.depthMM;
          pieces.push({ start, end: cut.end, bottom: cut.bottom, top: cut.top, thickness: rest, offset: -cut.niche.side * (f.thickness - rest) / 2 });
        }
      }
      cursor = Math.max(cursor, cut.end);
    }
    if (cursor < f.length) pieces.push({ start: cursor, end: f.length, bottom: 0, top: f.height });
    const own = bends.get(wall.id);
    // A rounded end: the straight wall stops where its faces start to bend, the bend fills the rest.
    const shift = own?.length ? bentShift(shifts.get(wall.id), own, f.length) : shifts.get(wall.id);
    const shaped = shift ? fitToJunctions(pieces, f, shift) : pieces;

    const offset = f.thickness / 2 + 100;
    const n = { x: -f.u.y, y: f.u.x };
    const samplesOn = (sign: number) =>
      [0.25, 0.5, 0.75].map((t) => {
        const p = at(f, f.length * t);
        return { x: p.x + n.x * offset * sign, y: p.y + n.y * offset * sign };
      });
    const fallback = wallColorFallback(wall);
    // The plan's rooms along each face, as the scene's own copies (same id, mm): the longest part names the face.
    const sceneRoom = (r: FloorMapShape) => rooms.find((x) => x.id === r.id) ?? r;
    const frontParts = facesOf?.(wall.id, 'front') ?? null;
    const backParts = facesOf?.(wall.id, 'back') ?? null;
    const longest = (parts: FaceRoom[]) => (parts.length ? sceneRoom(parts.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a)).room) : null);
    const frontRoom = frontParts ? longest(frontParts) : roomAt(samplesOn(1), roomEntries);
    const backRoom = backParts ? longest(backParts) : roomAt(samplesOn(-1), roomEntries);
    const faceColor = (side: 'front' | 'back', room: FloorMapShape | null) => {
      const own = sideFinish(wall, side, room?.id)?.color;
      if (isCssColor(own)) return own;
      return (isCssColor(room?.wallSurfaceColor) && room?.wallSurfaceColor) || fallback;
    };
    const band = (side: 'front' | 'back', room: FloorMapShape | null = side === 'front' ? frontRoom : backRoom) => {
      const lower = sideFinish(wall, side, room?.id)?.lower;
      const preset = lower ? bandMaterial(lower.material) : null;
      if (!lower || !preset) return undefined;
      const joint = preset.pattern === 'tileGrid' ? (lower.material === 'mosaic' ? 50 : 150) : preset.pattern === 'largeTile' ? 300 : undefined;
      return { top: Math.min(lower.heightMM, f.height), color: (isCssColor(lower.color) && lower.color) || preset.color, ...(joint ? { joint } : {}) };
    };
    // A face with parts per room: the wall is read along its length, and split where a room changes.
    const shared = (['front', 'back'] as const).some((side) => Object.keys(wall.sides?.[side]?.byRoom ?? {}).length > 0);
    let runs: WallRun[] | undefined;
    if (shared) {
      const steps = Math.max(1, Math.ceil(f.length / RUN_STEP_MM));
      const roomOn = (along: number, sign: number) => {
        const parts = sign === 1 ? frontParts : backParts;
        if (parts) {
          const t = along / f.length;
          const part = parts.find((x) => t >= x.from && t <= x.to);
          return part ? sceneRoom(part.room) : null;
        }
        const p = at(f, along);
        return roomAt([{ x: p.x + n.x * offset * sign, y: p.y + n.y * offset * sign }], roomEntries);
      };
      runs = [];
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * f.length, b = ((i + 1) / steps) * f.length, mid = (a + b) / 2;
        const fr = roomOn(mid, 1) ?? frontRoom, br = roomOn(mid, -1) ?? backRoom;
        const run: WallRun = { start: a, end: b, frontColor: faceColor('front', fr), backColor: faceColor('back', br), frontBand: band('front', fr), backBand: band('back', br) };
        const last = runs[runs.length - 1];
        const same = last && last.frontColor === run.frontColor && last.backColor === run.backColor && JSON.stringify([last.frontBand, last.backBand]) === JSON.stringify([run.frontBand, run.backBand]);
        if (same) last.end = b;
        else runs.push(run);
      }
      if (runs.length < 2) runs = undefined;
    }
    result.set(wall.id, {
      pieces: shaped,
      frontColor: faceColor('front', frontRoom),
      backColor: faceColor('back', backRoom),
      frontBand: band('front'),
      backBand: band('back'),
      ...(own?.length ? { bends: own } : {}),
      ...(runs ? { runs } : {}),
    });
  }
  // A wall run on to a corner's outside shows its end face beside the other wall's face: one colour, no seam.
  for (const [id, shift] of shifts) {
    const data = result.get(id);
    if (!data) continue;
    const colourOf = (face?: { wallId: string; side: 'front' | 'back' }) => {
      const other = face ? result.get(face.wallId) : undefined;
      return other ? (face!.side === 'front' ? other.frontColor : other.backColor) : undefined;
    };
    const bent = (end: 'start' | 'end') => !!data.bends?.some((b) => b.end === end);
    data.startCap = bent('start') ? undefined : colourOf(shift.startFace);
    data.endCap = bent('end') ? undefined : colourOf(shift.endFace);
  }
  return result;
}

/** The opening's foder per side for 3D, or nothing when it has none. */
function trimOf3D(opening: FloorMapShape, shapes: FloorMapShape[]): Pick<ResolvedOpening, 'trim'> {
  const sides = trimSides(opening, shapes);
  if (sides.length === 0) return {};
  const trim: NonNullable<ResolvedOpening['trim']> = {};
  for (const s of sides) trim[s.side] = { widthMM: s.sort.widthMM, color: s.sort.color };
  return { trim };
}

/** How far from the wall behind you the walk starts, mm: a step in from it, as you would stand in a doorway. */
const WALK_BACK_MM = 700;
/** The free sight a start needs, mm, and how far from anything standing it stands (dom 15 dec § 2.4). */
export const WALK_MIN_SIGHT_MM = 3000;
const WALK_CLEAR_MM = 500;
const WALK_WALL_CLEAR_MM = 400;
/** Eye height in Gå, mm (WalkControls stands you there). */
const EYE_HEIGHT_MM = 1600;

/** Something standing in the room, as walk mode's start sees it (scene mm, plan rotation in degrees). */
export interface WalkObstacle {
  centerX: number;
  centerY: number;
  width: number;
  depth: number;
  height: number;
  bottom: number;
  rotationDeg: number;
}

type Seg = [Point, Point];

/** The box's outline on the floor. */
function obstacleOutline(o: WalkObstacle): Point[] {
  const r = (o.rotationDeg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
    const x = (a * o.width) / 2, y = (b * o.depth) / 2;
    return { x: o.centerX + x * c - y * s, y: o.centerY + x * s + y * c };
  });
}

const ringSegs = (pts: Point[]): Seg[] => pts.map((a, i) => [a, pts[(i + 1) % pts.length]] as Seg);

function pointSegDist(p: Point, [a, b]: Seg): number {
  const ex = b.x - a.x, ey = b.y - a.y, l2 = ex * ex + ey * ey;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * ex), p.y - (a.y + t * ey));
}

/** How far a ray from `from` along `d` reaches before it meets a segment. */
function reachAlong(from: Point, d: Point, segs: Seg[]): number {
  let t = Infinity;
  for (const [a, b] of segs) {
    const ex = b.x - a.x, ey = b.y - a.y, den = d.x * ey - d.y * ex;
    if (Math.abs(den) < 1e-9) continue;
    const s = ((a.x - from.x) * ey - (a.y - from.y) * ex) / den;
    const u = ((a.x - from.x) * d.y - (a.y - from.y) * d.x) / den;
    if (s > 1e-6 && u >= 0 && u <= 1) t = Math.min(t, s);
  }
  return t;
}

/**
 * Where walk mode stands you and which way you face: at one end of the room's longest free sight, looking down it, so
 * the first picture shows the room (its bed, its sofa, a window), not the nearest wall (kort walk-starts-facing-the-room:
 * the bedroom opened on the wardrobe, the kitchen on the sink). What stands in the room blocks the sight too, and the
 * start keeps half a metre from it (dom 15 dec § 2.4: a shared link opened with half the screen a wardrobe). `sight` is
 * how far you see from there; under WALK_MIN_SIGHT_MM the caller may try a bigger room.
 */
export function walkStartView(
  target: Point,
  rooms: FloorMapShape[],
  windows: Point[] = [],
  obstacles: WalkObstacle[] = [],
): { at: Point; facing: Point; sight: number } | null {
  const start = walkStartPoint(target, rooms);
  if (!start) return null;
  const room = rooms.map(polygonPoints).filter((p): p is Point[] => !!p && p.length >= 3).find((p) => insidePolygon(start, p));
  if (!room) return { at: start, facing: { x: 0, y: -1 }, sight: 0 };
  const walls = ringSegs(room);
  // Only what stands at eye height and is in this room: a rug or a ceiling lamp blocks nothing.
  const boxes = obstacles
    .filter((o) => o.bottom < EYE_HEIGHT_MM && o.bottom + o.height > 300 && insidePolygon({ x: o.centerX, y: o.centerY }, room))
    .map(obstacleOutline);
  const things = boxes.flatMap(ringSegs);
  const segs = [...walls, ...things];
  const clearOf = (p: Point) =>
    insidePolygon(p, room) &&
    !boxes.some((b) => insidePolygon(p, b)) &&
    things.every((g) => pointSegDist(p, g) >= WALK_CLEAR_MM) &&
    walls.every((g) => pointSegDist(p, g) >= WALK_WALL_CLEAR_MM);

  const viewFrom = (p: Point) => {
    const sights = Array.from({ length: 16 }, (_, k) => {
      const d = { x: Math.cos((k * Math.PI) / 8), y: Math.sin((k * Math.PI) / 8) };
      const ahead = reachAlong(p, d, segs), back = reachAlong(p, { x: -d.x, y: -d.y }, segs);
      const far = { x: p.x + d.x * ahead, y: p.y + d.y * ahead };
      // A sight is as long both ways: face the end with a window, the way you would look into a room from its door.
      const window = Math.min(Infinity, ...windows.map((w) => Math.hypot(w.x - far.x, w.y - far.y)));
      return { d, len: ahead + back, back, window };
    }).filter((v) => Number.isFinite(v.len));
    if (!sights.length) return null;
    const longest = Math.max(...sights.map((v) => v.len));
    const best = sights.filter((v) => v.len >= 0.9 * longest).reduce((a, b) => (b.window < a.window - 1 || (Math.abs(b.window - a.window) <= 1 && b.len > a.len) ? b : a));
    const step = Math.max(0, best.back - WALK_BACK_MM);
    const at = { x: p.x - best.d.x * step, y: p.y - best.d.y * step };
    return { at, facing: best.d, sight: reachAlong(at, best.d, segs) };
  };

  // The room's middle, when it is free and sees far: as before, so a room without furniture opens as it did.
  const first = clearOf(start) ? viewFrom(start) : null;
  if (first && first.sight >= WALK_MIN_SIGHT_MM && clearOf(first.at)) return first;
  // Otherwise the free spot that sees furthest.
  const xs = room.map((q) => q.x), ys = room.map((q) => q.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const cell = Math.max(250, Math.max(maxX - minX, maxY - minY) / 14);
  let best = first && clearOf(first.at) ? first : null;
  for (let x = minX + cell / 2; x < maxX; x += cell) {
    for (let y = minY + cell / 2; y < maxY; y += cell) {
      const p = { x, y };
      if (!clearOf(p)) continue;
      const v = viewFrom(p);
      if (v && clearOf(v.at) && (!best || v.sight > best.sight + 1)) best = v;
    }
  }
  return best ?? first ?? { at: start, facing: { x: 0, y: -1 }, sight: 0 };
}

/** The room with the largest floor, for a walk that found no free sight where it began. */
export function largestRoom(rooms: FloorMapShape[]): FloorMapShape | null {
  let best: FloorMapShape | null = null, area = 0;
  for (const r of rooms) {
    const pts = polygonPoints(r);
    const a = pts ? polygonArea(pts) : 0;
    if (a > area) [best, area] = [r, a];
  }
  return best;
}
