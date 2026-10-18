/**
 * Which wall on the plan an elevation sheet's view shows: the room wall as
 * long as the view is wide (BACKLOG import-one-door-ask-and-suggest). The
 * import says "Den passar väggen åt norr i Kök" and opens that wall, so a wall
 * view no longer has to be imported from inside the wall it belongs to.
 *
 * Pure: shapes and view widths in, the best wall per view out.
 */

import type { FloorMapShape, LineCoordinates } from '../types';
import { wallPages, type WallLine } from './edgeRuns';
import { FIT_SHARE } from './elevationImport';
import { assignViews, wallFacing, type Compass, type ViewIn } from '@/lib/vectorPlan/viewWalls';

export type { Compass };

export interface WallFit {
  roomShapeId: string;
  roomName: string | null;
  wallId: string;
  lengthMm: number;
  /** The way the wall faces from the room, screen up = north. */
  direction: Compass;
  /** |view width − wall length| / wall length. */
  off: number;
  /** Within the fit the elevation import itself accepts. */
  fits: boolean;
}

type Pt = { x: number; y: number };

const pointsOf = (s: FloorMapShape): Pt[] => (s.coordinates as { points?: Pt[] })?.points ?? [];

const DOORISH: ReadonlySet<string> = new Set(['door', 'sliding', 'balcony_door', 'passage']);
/** How far from a room's edge a door's centre may lie and still be its wall, mm: a door often sits in a short alcove off the room. */
const DOOR_REACH_MM = 450;

/** Where each door or opening sits, in world units, with its wall. */
function doorPoints(shapes: FloorMapShape[], walls: WallLine[]): { at: Pt }[] {
  const byId = new Map(walls.map((w) => [w.id, w]));
  return shapes.flatMap((s) => {
    const w = s.type === 'opening' && s.parentWallId && DOORISH.has(s.openingKind ?? '') ? byId.get(s.parentWallId) : undefined;
    if (!w) return [];
    const t = s.positionOnWall ?? 0.5;
    return [{ at: { x: w.x1 + (w.x2 - w.x1) * t, y: w.y1 + (w.y2 - w.y1) * t } }];
  });
}

/** Every walled page of every room on the plan, with its length in mm and whether a door is in it. */
export function planWallPages(shapes: FloorMapShape[], planId: string | null, pxPerMm: number) {
  const onPlan = (s: FloorMapShape) => !planId || !s.planId || s.planId === planId;
  const walls: WallLine[] = shapes
    .filter((s) => s.type === 'wall' && onPlan(s))
    .map((s) => ({ id: s.id, ...(s.coordinates as LineCoordinates), thicknessMM: s.thicknessMM }));
  const doors = doorPoints(shapes.filter(onPlan), walls);
  return shapes
    .filter((s) => s.type === 'room' && onPlan(s) && !s.metadata?.detached && pointsOf(s).length >= 3)
    .flatMap((room) => {
      const pts = pointsOf(room);
      return wallPages(pts, walls, pxPerMm)
        .filter((page) => page.wallIds.length > 0)
        .map((page) => {
          const L = Math.hypot(page.end.x - page.start.x, page.end.y - page.start.y);
          const ux = (page.end.x - page.start.x) / (L || 1), uy = (page.end.y - page.start.y) / (L || 1);
          // The opening's centre lies in the wall, just outside the room's edge; the wall piece over a door is often its own wall.
          const door = doors.some((d) => {
            const along = (d.at.x - page.start.x) * ux + (d.at.y - page.start.y) * uy;
            const across = Math.abs((d.at.x - page.start.x) * -uy + (d.at.y - page.start.y) * ux);
            return along > 0 && along < L && across <= DOOR_REACH_MM * pxPerMm;
          });
          return {
            roomShapeId: room.id,
            roomName: room.name?.trim() || null,
            wallId: page.wallIds[0],
            lengthMm: L / pxPerMm,
            // Faced by the run's first real edge: a run's span can lie a step off the outline.
            direction: wallFacing(pts[page.edgeIndex], pts[(page.edgeIndex + 1) % pts.length], pts),
            door,
            start: page.start,
            end: page.end,
          };
        });
    });
}

/**
 * The wall each view shows (null when the plan has no walled rooms). The
 * sheet's views are read together: they are one room's walls, each its own
 * (lib/vectorPlan/viewWalls.ts), so a WC wall is not handed to the kitchen
 * because the kitchen happens to have a wall that long, and a view with a
 * door goes to the wall with the door.
 */
export function wallsForViews(views: ViewIn[], shapes: FloorMapShape[], planId: string | null, pxPerMm: number): (WallFit | null)[] {
  const pages = planWallPages(shapes, planId, pxPerMm).map((p) => ({ ...p, roomKey: p.roomShapeId }));
  return assignViews(views, pages).map((fit) => {
    if (!fit) return null;
    const { roomShapeId, roomName, wallId, direction } = fit.page;
    // A stepped side (a door alcove, a niche) is matched as a whole: say its length, open its longest wall.
    return { roomShapeId, roomName, wallId, direction, lengthMm: fit.spanMm, off: fit.off, fits: fit.off <= FIT_SHARE };
  });
}
