/**
 * Visa bara rummet (Carl 17 dec: "ett Rum fokus läge, som bara visar det specifika rummet man vill arbeta med ... som
 * inte tar bort annan funktion"). Every view shows one room: its floor, every wall it lies against, the doors and
 * windows in them, and what stands in it. A wall that runs on past the room is drawn to the room's ends (Carl 17 dec,
 * "vi kör 2"): the wall stays one and is never cut in the drawing, only the view stops there, and the doors past the
 * cut go with the rest of the home. The rest of the home is a hairline. Like the möbel view
 * it is a filter on what is shown, never a mode of its own: every tool works, nothing in the drawing changes, and
 * what is hidden is gone for snapping and collisions too. What is made while it is on stays in sight.
 */
import { useMemo } from 'react';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { wallsAroundRoom } from './sync/roomDrawnMetrics';
import { isUnifiedObjectShape, objectPlacement } from './objects/objectModel';
import { boundsCenter, shapeBounds } from './geometry/bounds';
import { openingPlacement, wallFrame } from './geometry/openingGeometry';
import { mmToWorld } from './core/units';
import { roomAt } from '../utils/floorZones';
import { boxOf, frameBesideDock } from './review/dockCamera';

type Focus = { roomId: string; known: ReadonlySet<string> };

const centerOf = (s: FloorMapShape) => {
  if (isUnifiedObjectShape(s)) return objectPlacement(s).center;
  const b = shapeBounds(s);
  return b ? boundsCenter(b) : null;
};

/**
 * The walls a room shows: every wall that faces it, shared or not. A wall that only touches one of its corners (the
 * next room's stub) is not one of them (blind review 17 dec: it floated beside the kitchen in 3D).
 */
export function focusWallIds(room: FloorMapShape, shapes: FloorMapShape[]): Set<string> {
  return new Set(wallsAroundRoom(room, shapes).map((w) => w.id));
}

/** The stretch of a wall a view draws, as parts of its length (0 at its start, 1 at its end). */
export type WallSpan = { from: number; to: number };

type Pt = { x: number; y: number };
const pointsOf = (s: FloorMapShape): Pt[] => (s.coordinates as { points?: Pt[] }).points ?? [];
const SPAN_TOL_MM = 20;

/**
 * Where each of the room's walls stops being the room's: from the first to the last stretch of the room's outline in
 * the wall's thickness, on to the far face of the wall across each corner. Only walls that run on past the room are
 * listed; a wall the room has whole is drawn whole.
 */
export function focusWallSpans(room: FloorMapShape, shapes: FloorMapShape[], wallIds: ReadonlySet<string>): Map<string, WallSpan> {
  const spans = new Map<string, WallSpan>();
  const pts = pointsOf(room);
  if (pts.length < 3) return spans;
  const walls = shapes.filter((s) => s.type === 'wall' && wallIds.has(s.id));
  for (const wall of walls) {
    const f = wallFrame(wall);
    if (!f) continue;
    const tol = f.halfThickness + mmToWorld(SPAN_TOL_MM);
    const along = (p: Pt) => (p.x - f.a.x) * f.u.x + (p.y - f.a.y) * f.u.y;
    const across = (p: Pt) => Math.abs((p.x - f.a.x) * f.n.x + (p.y - f.a.y) * f.n.y);
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      if (across(p) > tol || across(q) > tol) continue;
      lo = Math.min(lo, along(p), along(q));
      hi = Math.max(hi, along(p), along(q));
    }
    if (!(hi > lo)) continue;
    // From the room's corner on through the wall across it, to its far face.
    const reach = (end: number, dir: 1 | -1): number => {
      const corner = { x: f.a.x + f.u.x * end, y: f.a.y + f.u.y * end };
      let best = f.halfThickness;
      for (const other of walls) {
        const g = other === wall ? null : wallFrame(other);
        if (!g || Math.abs(g.u.x * f.u.x + g.u.y * f.u.y) > 0.3) continue;
        const off = (corner.x - g.a.x) * g.n.x + (corner.y - g.a.y) * g.n.y;
        if (Math.abs(off) > g.halfThickness + mmToWorld(SPAN_TOL_MM)) continue;
        const t = (corner.x - g.a.x) * g.u.x + (corner.y - g.a.y) * g.u.y;
        if (t < -g.halfThickness * 2 || t > g.length + g.halfThickness * 2) continue;
        // How far on along this wall the other's far face lies.
        const centre = -off * (g.n.x * f.u.x + g.n.y * f.u.y) * dir;
        best = Math.max(best, centre + g.halfThickness);
      }
      return best;
    };
    const from = Math.max(0, (lo - reach(lo, -1)) / f.length);
    const to = Math.min(1, (hi + reach(hi, 1)) / f.length);
    const eps = mmToWorld(SPAN_TOL_MM) / f.length;
    if (from > eps || to < 1 - eps) spans.set(wall.id, { from: from > eps ? from : 0, to: to < 1 - eps ? to : 1 });
  }
  return spans;
}

/** An opening lies at least partly in the stretch of its wall that is drawn. */
function openingInSpan(opening: FloorMapShape, wall: FloorMapShape | undefined, span: WallSpan | undefined): boolean {
  if (!wall || !span) return true;
  const f = wallFrame(wall);
  const rect = openingPlacement(opening, wall)?.rect;
  if (!f || !rect) return true;
  const ts = rect.map((p) => ((p.x - f.a.x) * f.u.x + (p.y - f.a.y) * f.u.y) / f.length);
  return Math.max(...ts) >= span.from && Math.min(...ts) <= span.to;
}

/** The room shown alone, its walls and where each is cut, or null when the whole home is. */
export function focusLayout(shapes: FloorMapShape[], focus: Focus | null) {
  if (!focus) return null;
  const room = shapes.find((s) => s.id === focus.roomId && s.type === 'room');
  if (!room) return null;
  const walls = focusWallIds(room, shapes);
  return { room, walls, spans: focusWallSpans(room, shapes, walls) };
}

/**
 * The shapes shown while one room is: the room, its walls and their openings, what stands in it, what was made since,
 * and everything on other plans (not drawn here anyway). The drawing under the plan stays.
 */
export function roomFocusShapes(shapes: FloorMapShape[], focus: Focus | null): FloorMapShape[] {
  const layout = focusLayout(shapes, focus);
  if (!focus || !layout) return shapes;
  const { room, walls, spans } = layout;
  const planId = room.planId ?? null;
  const wallById = new Map(shapes.filter((s) => s.type === 'wall').map((s) => [s.id, s]));
  return shapes.filter((s) => {
    if (s.id === room.id || !focus.known.has(s.id)) return true;
    if (planId && s.planId && s.planId !== planId) return true;
    if (s.type === 'room') return false;
    if (s.type === 'wall') return walls.has(s.id);
    if (s.type === 'opening' || s.parentWallId) {
      if (!s.parentWallId || !walls.has(s.parentWallId)) return false;
      return s.type !== 'opening' || openingInSpan(s, wallById.get(s.parentWallId), spans.get(s.parentWallId));
    }
    if (s.type === 'image') return true;
    const at = centerOf(s);
    if (!at) return true;
    const inRoom = roomAt(shapes, planId, at);
    if (inRoom) return inRoom.id === room.id;
    // In no room: in the thickness of one of its walls (a radiator, a hung cabinet) it is the room's; out in the
    // garden or in a neighbour's wall it is not.
    return !!s.wallRelative?.wallId && walls.has(s.wallRelative.wallId);
  });
}

/** What the views show now (render), with the room focus applied. */
export function useRoomFocusShapes(shapes: FloorMapShape[]): FloorMapShape[] {
  const focus = useEditorUiStore((s) => s.roomFocus);
  return useMemo(() => roomFocusShapes(shapes, focus), [shapes, focus]);
}

/** What a tool may snap to or collide with now (callbacks). */
export function viewShapes(shapes: FloorMapShape[]): FloorMapShape[] {
  return roomFocusShapes(shapes, useEditorUiStore.getState().roomFocus);
}

/** A display copy of a wall between two parts of its length; never stored. */
export function wallPiece(wall: FloorMapShape, from: number, to: number, key: string): FloorMapShape {
  const f = wallFrame(wall)!;
  const at = (t: number) => ({ x: f.a.x + f.u.x * f.length * t, y: f.a.y + f.u.y * f.length * t });
  const a = at(from), b = at(to);
  return { ...wall, id: `${wall.id}:${key}`, coordinates: { ...(wall.coordinates as object), x1: a.x, y1: a.y, x2: b.x, y2: b.y } } as FloorMapShape;
}

/**
 * The walls hidden by the focus, for the hairline of the rest of the home: the hidden walls whole, and the stretch of
 * each shown wall past the room's ends.
 */
export function hiddenWalls(shapes: FloorMapShape[], focus: Focus | null, planId: string | null): FloorMapShape[] {
  const layout = focusLayout(shapes, focus);
  if (!layout) return [];
  const shown = new Set(roomFocusShapes(shapes, focus).map((s) => s.id));
  const onPlan = (s: FloorMapShape) => !planId || !s.planId || s.planId === planId;
  const out = shapes.filter((s) => s.type === 'wall' && !shown.has(s.id) && onPlan(s) && wallFrame(s));
  for (const [id, span] of layout.spans) {
    const wall = shapes.find((s) => s.id === id);
    if (!wall || !onPlan(wall)) continue;
    if (span.from > 0) out.push(wallPiece(wall, 0, span.from, 'start'));
    if (span.to < 1) out.push(wallPiece(wall, span.to, 1, 'end'));
  }
  return out;
}

/**
 * The plan's walls and openings drawn only here while a room is shown alone: the room's floor and each shown wall's
 * band, a wall past the room only to its ends. Null when nothing is cut (then nothing needs clipping).
 */
export function focusClipPolygons(shapes: FloorMapShape[], focus: Focus | null): Pt[][] | null {
  const layout = focusLayout(shapes, focus);
  if (!layout || layout.spans.size === 0) return null;
  const shown = roomFocusShapes(shapes, focus).filter((s) => s.type === 'wall');
  const ccw = (poly: Pt[]) => {
    let area = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      area += p.x * q.y - q.x * p.y;
    }
    return area < 0 ? [...poly].reverse() : poly;
  };
  const polys: Pt[][] = [ccw(pointsOf(layout.room))];
  for (const wall of shown) {
    const f = wallFrame(wall);
    if (!f) continue;
    const span = layout.spans.get(wall.id);
    // An uncut end reaches through the wall it meets, so the corner stays whole, and no further: a door swinging
    // out past the corner is the next room's (blind look 17 dec: its leaf stuck out of the hall).
    const over = (end: Pt) =>
      Math.max(
        0,
        ...shown.map((g) => {
          const gf = g === wall ? null : wallFrame(g);
          if (!gf) return 0;
          const off = Math.abs((end.x - gf.a.x) * gf.n.x + (end.y - gf.a.y) * gf.n.y);
          const t = (end.x - gf.a.x) * gf.u.x + (end.y - gf.a.y) * gf.u.y;
          const near = off <= gf.halfThickness + mmToWorld(SPAN_TOL_MM) && t >= -gf.halfThickness && t <= gf.length + gf.halfThickness;
          return near ? gf.halfThickness + mmToWorld(1) : 0;
        }),
      );
    const lo = span && span.from > 0 ? span.from * f.length : -over(f.a);
    const hi = span && span.to < 1 ? span.to * f.length : f.length + over(f.b);
    const h = f.halfThickness + mmToWorld(1);
    const at = (t: number, s: number) => ({ x: f.a.x + f.u.x * t + f.n.x * s, y: f.a.y + f.u.y * t + f.n.y * s });
    polys.push(ccw([at(lo, -h), at(hi, -h), at(hi, h), at(lo, h)]));
  }
  return polys;
}

/** The rooms one can show alone on the plan in view, named, in reading order. */
export function focusableRooms(shapes: FloorMapShape[], planId: string | null): FloorMapShape[] {
  return shapes
    .filter((s) => s.type === 'room' && (!planId || !s.planId || s.planId === planId))
    .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'sv'));
}

/** Show this room alone, in the view one is in: the plan frames it, 3D turns to it. */
export function showOnlyRoom(roomId: string): void {
  const store = useFloorMapStore.getState();
  const room = store.shapes.find((s) => s.id === roomId && s.type === 'room');
  if (!room) return;
  const ui = useEditorUiStore.getState();
  ui.setRoomFocus({ roomId, known: new Set(store.shapes.map((s) => s.id)) });
  // A selection outside the room would be invisible and still be what Delete takes.
  const shown = new Set(viewShapes(store.shapes).map((s) => s.id));
  store.setSelectedShapeIds(store.selectedShapeIds.filter((id) => shown.has(id)));
  if (store.viewMode === '3d') ui.setFocusRoomId(roomId);
  // The room's floor, not its walls: a long wall shared with the hall would pull the room off centre.
  else if (store.viewMode === 'floor') frameBesideDock(boxOf([roomId]), 0.7);
}

export function showWholeHome(): void {
  useEditorUiStore.getState().setRoomFocus(null);
}
