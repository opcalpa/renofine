/**
 * Which wall on the plan an elevation sheet's view shows: the room wall as
 * long as the view is wide (BACKLOG import-one-door-ask-and-suggest). The
 * import says "Den passar väggen åt norr i Kök" and opens that wall, so a wall
 * view no longer has to be imported from inside the wall it belongs to.
 *
 * Each view gets up to three candidates. The sheet's views are read together
 * (lib/vectorPlan/viewWalls.ts) for the suggestion; the sheet's own word for
 * the room ("kök" in the file name) wins when that room has a wall close
 * enough (BACKLOG elevation-import-choose-wall), and the rest of the list is
 * the nearest walls by length. Off by more than ASK_OFF, the import asks
 * instead of suggesting.
 *
 * Pure: shapes and views in, the candidate walls per view out.
 */

import type { FloorMapShape, LineCoordinates } from '../types';
import { wallPages, type WallLine } from './edgeRuns';
import { FIT_SHARE } from './elevationImport';
import { assignViews, wallFacing, INSTALLATION_BOX_MM, type Compass, type ViewIn } from '@/lib/vectorPlan/viewWalls';
import { roomTypeFromName, roomTypeOf, type RoomType } from '../utils/roomType';
import { isBoundary } from '../utils/wallKind';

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
  /** The room is the kind the sheet names ("kök" ⇒ a kitchen). */
  named: boolean;
  /**
   * The middle of the page to open, world units. One wall can back several pages of a room (a long
   * wall past a niche): the wall view opens the page nearest this point, not the first that wall backs.
   */
  at: Pt;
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

const TOILET_IDS = /^(plumbing_toilet|toilet_)/;

/** Where the plan's toilets stand, world units. */
function toiletPoints(shapes: FloorMapShape[]): Pt[] {
  return shapes.flatMap((s) => {
    const id = s.metadata?.unifiedObjectId;
    if (typeof id !== 'string' || !TOILET_IDS.test(id)) return [];
    const x = Number(s.metadata?.placementX), y = Number(s.metadata?.placementY);
    return Number.isFinite(x) && Number.isFinite(y) ? [{ x, y }] : [];
  });
}

function insideRoom(p: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** Every walled page of every room on the plan, with its length in mm and whether a door is in it. */
export function planWallPages(shapes: FloorMapShape[], planId: string | null, pxPerMm: number) {
  const onPlan = (s: FloorMapShape) => !planId || !s.planId || s.planId === planId;
  const walls: WallLine[] = shapes
    .filter((s) => s.type === 'wall' && onPlan(s))
    .map((s) => ({ id: s.id, ...(s.coordinates as LineCoordinates), thicknessMM: s.thicknessMM }));
  const doors = doorPoints(shapes.filter(onPlan), walls);
  // The wall view leaves room boundaries out of its pages (RoomElevationView): so do its pages here, or
  // a page's first wall is one the wall view does not have and it opens on its first page instead.
  const boundary = new Set(shapes.filter((s) => s.type === 'wall' && isBoundary(s)).map((s) => s.id));
  const viewWalls = walls.filter((w) => !boundary.has(w.id));
  const toilets = toiletPoints(shapes.filter(onPlan));
  return shapes
    .filter((s) => s.type === 'room' && onPlan(s) && !s.metadata?.detached && pointsOf(s).length >= 3)
    .flatMap((room) => {
      const pts = pointsOf(room);
      // A room with a toilet has its installation box: its elevations may run that much past the plan's sides.
      const slackMm = toilets.some((t) => insideRoom(t, pts)) ? INSTALLATION_BOX_MM : 0;
      return wallPages(pts, viewWalls, pxPerMm)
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
            roomType: roomTypeOf(room, shapes).type,
            wallId: page.wallIds[0],
            lengthMm: L / pxPerMm,
            // Faced by the run's first real edge: a run's span can lie a step off the outline.
            direction: wallFacing(pts[page.edgeIndex], pts[(page.edgeIndex + 1) % pts.length], pts),
            door,
            slackMm,
            start: page.start,
            end: page.end,
            at: { x: (page.start.x + page.end.x) / 2, y: (page.start.y + page.end.y) / 2 },
          };
        });
    });
}

/** The room kind a sheet's file name speaks of ("Kök vy A.pdf" ⇒ kitchen), if any. */
export function sheetRoomType(fileName: string): RoomType | null {
  const words = fileName.replace(/\.pdf$/i, '').replace(/[_\-.]+/g, ' ');
  return roomTypeFromName(words) ?? roomTypeFromName(words.replace(/\p{L}+/gu, (w) => ASCII_ROOM_WORDS[w.toLowerCase()] ?? w));
}

/** File names are often typed without å/ä/ö ("vaggvy-kok.pdf"). */
const ASCII_ROOM_WORDS: Record<string, string> = { kok: 'kök', tvatt: 'tvätt', forrad: 'förråd', entre: 'entré' };

const widthOf = (v: ViewIn) => (typeof v === 'number' ? v : v.widthMm);

/**
 * Up to three walls per view, best first. The suggestion is the joint reading
 * of the sheet (its views are one room's walls; a view with a door goes to the
 * wall with the door), unless the sheet names a room and that room has a wall
 * within ASK_OFF. The rest are the nearest walls by length.
 */
export function wallsForViews(
  views: ViewIn[],
  shapes: FloorMapShape[],
  planId: string | null,
  pxPerMm: number,
  sheetRoom: RoomType | null = null,
): ViewWalls[] {
  const pages = planWallPages(shapes, planId, pxPerMm);
  const assigned = assignViews(views, pages.map((p) => ({ ...p, roomKey: p.roomShapeId })));
  const fitOf = (p: (typeof pages)[number], lengthMm: number, off: number): WallFit => ({
    roomShapeId: p.roomShapeId,
    roomName: p.roomName,
    wallId: p.wallId,
    direction: p.direction,
    lengthMm,
    off,
    fits: off <= FIT_SHARE,
    named: sheetRoom !== null && p.roomType === sheetRoom,
    at: p.at,
  });
  return views.map((view, i) => {
    const width = widthOf(view);
    const ranked = pages
      .map((p) => {
        const off = Math.abs(width - p.lengthMm) / p.lengthMm;
        const fit = fitOf(p, p.lengthMm, off);
        return { fit, score: off - (fit.named ? NAMED_BONUS : 0) };
      })
      .sort((a, b) => a.score - b.score)
      .map((r) => r.fit);
    const joint = assigned[i];
    // A stepped side (a door alcove, a niche) is matched as a whole: say its length, open its longest wall.
    let best: WallFit | null = joint ? fitOf(joint.page, joint.spanMm, joint.off) : ranked[0] ?? null;
    const byName = ranked.find((f) => f.named && f.off <= ASK_OFF);
    // The name weighs NAMED_BONUS, no more: an exact fit elsewhere still beats a 12 % miss in the named room.
    if (byName && best && !best.named && byName.off - NAMED_BONUS < best.off) best = byName;
    if (!best) return { candidates: [], suggest: false };
    const candidates = [best, ...ranked.filter((f) => f.wallId !== best!.wallId)].slice(0, CANDIDATES);
    return { candidates, suggest: best.off <= ASK_OFF };
  });
}

interface SegmentLike {
  walls?: { id: string }[];
  edge: { start: Pt; end: Pt };
}

/**
 * The wall view's page for "Öppna väggen": of the pages backed by `wallId`, the one nearest `at`
 * (the page the sheet's view was matched to). A long wall past a niche backs the niche's short page
 * too, and taking the first page it backs opened 840 mm of Jossi's bathroom for a 2 700 mm view
 * (blind review 21 okt). Index into `segments`, or -1.
 */
export function segmentForWall(segments: readonly SegmentLike[], wallId: string, at?: Pt): number {
  const holding = segments.map((seg, i) => ({ seg, i })).filter(({ seg }) => seg.walls?.some((w) => w.id === wallId));
  if (!holding.length) return -1;
  if (!at || holding.length === 1) return holding[0].i;
  const dist = ({ edge: { start: a, end: b } }: SegmentLike) => {
    const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((at.x - a.x) * (b.x - a.x) + (at.y - a.y) * (b.y - a.y)) / L2));
    return Math.hypot(at.x - (a.x + t * (b.x - a.x)), at.y - (a.y + t * (b.y - a.y)));
  };
  return holding.reduce((best, h) => (dist(h.seg) < dist(best.seg) ? h : best)).i;
}
