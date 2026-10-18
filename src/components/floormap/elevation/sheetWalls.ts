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
import { assignViews } from '@/lib/vectorPlan/viewWalls';

export type Compass = 'north' | 'south' | 'east' | 'west';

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

function compassOf(mid: Pt, centre: Pt): Compass {
  const dx = mid.x - centre.x, dy = mid.y - centre.y;
  if (Math.abs(dy) >= Math.abs(dx)) return dy < 0 ? 'north' : 'south';
  return dx > 0 ? 'east' : 'west';
}

/** Every walled page of every room on the plan, with its length in mm. */
export function planWallPages(shapes: FloorMapShape[], planId: string | null, pxPerMm: number) {
  const onPlan = (s: FloorMapShape) => !planId || !s.planId || s.planId === planId;
  const walls: WallLine[] = shapes
    .filter((s) => s.type === 'wall' && onPlan(s))
    .map((s) => ({ id: s.id, ...(s.coordinates as LineCoordinates), thicknessMM: s.thicknessMM }));
  return shapes
    .filter((s) => s.type === 'room' && onPlan(s) && !s.metadata?.detached && pointsOf(s).length >= 3)
    .flatMap((room) => {
      const pts = pointsOf(room);
      const centre = { x: pts.reduce((n, p) => n + p.x, 0) / pts.length, y: pts.reduce((n, p) => n + p.y, 0) / pts.length };
      return wallPages(pts, walls, pxPerMm)
        .filter((page) => page.wallIds.length > 0)
        .map((page) => ({
          roomShapeId: room.id,
          roomName: room.name?.trim() || null,
          wallId: page.wallIds[0],
          lengthMm: Math.hypot(page.end.x - page.start.x, page.end.y - page.start.y) / pxPerMm,
          direction: compassOf({ x: (page.start.x + page.end.x) / 2, y: (page.start.y + page.end.y) / 2 }, centre),
        }));
    });
}

/**
 * The wall each view shows (null when the plan has no walled rooms). The
 * sheet's views are read together: they are one room's walls, each its own
 * (lib/vectorPlan/viewWalls.ts), so a WC wall is not handed to the kitchen
 * because the kitchen happens to have a wall that long.
 */
export function wallsForViews(viewWidthsMm: number[], shapes: FloorMapShape[], planId: string | null, pxPerMm: number): (WallFit | null)[] {
  const pages = planWallPages(shapes, planId, pxPerMm).map((p) => ({ ...p, roomKey: p.roomShapeId }));
  return assignViews(viewWidthsMm, pages).map((fit) => {
    if (!fit) return null;
    const { roomKey: _roomKey, ...page } = fit.page;
    return { ...page, off: fit.off, fits: fit.off <= FIT_SHARE };
  });
}
