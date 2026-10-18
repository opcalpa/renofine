/**
 * Which wall on the plan an elevation sheet's view shows: the room wall as
 * long as the view is wide (BACKLOG import-one-door-ask-and-suggest). The
 * import says "Den passar väggen åt norr i Kök" and opens that wall, so a wall
 * view no longer has to be imported from inside the wall it belongs to.
 *
 * Several walls can be as wide as a view (two 4 m walls), so each view gets
 * up to three candidates, and the sheet's own word for the room ("kök" in the
 * file name) weighs in: the kitchen's wall before the living room's
 * (BACKLOG elevation-import-choose-wall). Off by more than ASK_OFF, the import
 * asks instead of suggesting.
 *
 * Pure: shapes and view widths in, the candidate walls per view out.
 */

import type { FloorMapShape, LineCoordinates } from '../types';
import { wallPages, type WallLine } from './edgeRuns';
import { FIT_SHARE } from './elevationImport';
import { roomTypeFromName, roomTypeOf, type RoomType } from '../utils/roomType';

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
  /** The room is the kind the sheet names ("kök" ⇒ a kitchen). */
  named: boolean;
}

/** Further off than this, the view's wall is asked for, not suggested. */
export const ASK_OFF = 0.15;
/** How many walls a view offers to choose between. */
const CANDIDATES = 3;
/** A wall in the room the sheet names counts as this much closer in width. */
const NAMED_BONUS = 0.1;

export interface ViewWalls {
  /** Best first; empty when the plan has no walled rooms. */
  candidates: WallFit[];
  /** The first is close enough to suggest; otherwise the person picks. */
  suggest: boolean;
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
          roomType: roomTypeOf(room, shapes).type,
          wallId: page.wallIds[0],
          lengthMm: Math.hypot(page.end.x - page.start.x, page.end.y - page.start.y) / pxPerMm,
          direction: compassOf({ x: (page.start.x + page.end.x) / 2, y: (page.start.y + page.end.y) / 2 }, centre),
        }));
    });
}

/** The room kind a sheet's file name speaks of ("Kök vy A.pdf" ⇒ kitchen), if any. */
export function sheetRoomType(fileName: string): RoomType | null {
  const words = fileName.replace(/\.pdf$/i, '').replace(/[_\-.]+/g, ' ');
  return roomTypeFromName(words) ?? roomTypeFromName(words.replace(/\p{L}+/gu, (w) => ASCII_ROOM_WORDS[w.toLowerCase()] ?? w));
}

/** File names are often typed without å/ä/ö ("vaggvy-kok.pdf"). */
const ASCII_ROOM_WORDS: Record<string, string> = { kok: 'kök', tvatt: 'tvätt', forrad: 'förråd', hallen: 'hallen', entre: 'entré', klk: 'klk' };

/** Up to three walls per view, best first, with the sheet's room weighing in. */
export function wallsForViews(
  viewWidthsMm: number[],
  shapes: FloorMapShape[],
  planId: string | null,
  pxPerMm: number,
  sheetRoom: RoomType | null = null,
): ViewWalls[] {
  const pages = planWallPages(shapes, planId, pxPerMm);
  return viewWidthsMm.map((width) => {
    const ranked = pages
      .map(({ roomType, ...p }) => {
        const off = Math.abs(width - p.lengthMm) / p.lengthMm;
        const named = sheetRoom !== null && roomType === sheetRoom;
        return { fit: { ...p, off, fits: off <= FIT_SHARE, named }, score: off - (named ? NAMED_BONUS : 0) };
      })
      .sort((a, b) => a.score - b.score)
      .map((r) => r.fit);
    const candidates = ranked.slice(0, CANDIDATES);
    return { candidates, suggest: !!candidates[0] && candidates[0].off <= ASK_OFF };
  });
}
