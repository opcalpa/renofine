/**
 * A home without a front door (kort review-entrance-door-2026-12-14). The model reads the same drawing differently
 * from run to run: one import of Gotlandsgatan 71 lacked the door at the top of the kapprum, the next had it. A flat
 * has exactly one door to the outside, so "Se över ritningen" says so when an imported home has none, and Visa shows
 * the walls to the outside, where it would sit. Nothing is drawn by itself: only the owner knows where the door is.
 *
 * A door "to the outside" has a room on one side of its wall and no room on the other. Only an imported home of
 * three rooms or more is asked about: a room drawn on a fresh sheet has no front door yet, and that is no fault.
 */
import type { FloorMapShape, LineCoordinates } from '../../types';
import { mmToWorld } from '../core/units';
import { openingPlacement } from '../geometry/openingGeometry';
import { pointInPolygon } from '../geometry/pointInPolygon';
import type { Finding } from './planReview';

type Point = { x: number; y: number };

const ENTRANCE_KINDS: ReadonlyArray<NonNullable<FloorMapShape['openingKind']>> = ['door', 'sliding'];
/** How far past the wall's face a side is looked at, mm. */
const PROBE_MM = 300;

const onPlan = (s: FloorMapShape, planId: string | null) => !planId || !s.planId || s.planId === planId;
const roomPolys = (shapes: FloorMapShape[], planId: string | null): Point[][] =>
  shapes
    .filter((s) => s.type === 'room' && onPlan(s, planId) && !s.hidden && s.metadata?.outdoor !== true)
    .map((s) => (s.coordinates as { points?: Point[] } | undefined)?.points ?? [])
    .filter((p) => p.length >= 3);

/** Whether each side of a wall, at a point on it, lies in a room. */
function sides(wall: FloorMapShape, at: Point, rooms: Point[][]): [boolean, boolean] | null {
  const c = wall.coordinates as LineCoordinates | undefined;
  if (typeof c?.x1 !== 'number') return null;
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (!len) return null;
  const n = { x: -(c.y2 - c.y1) / len, y: (c.x2 - c.x1) / len };
  const reach = mmToWorld((wall.thicknessMM ?? 100) / 2 + PROBE_MM);
  const inRoom = (p: Point) => rooms.some((poly) => pointInPolygon(p, poly));
  return [inRoom({ x: at.x + n.x * reach, y: at.y + n.y * reach }), inRoom({ x: at.x - n.x * reach, y: at.y - n.y * reach })];
}

const imported = (s: FloorMapShape) => {
  const source = (s.metadata as { source?: string } | undefined)?.source;
  return source === 'vector-pdf' || source === 'picture' || source === 'raster';
};

export function entranceFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const rooms = roomPolys(shapes, planId);
  if (rooms.length < 3) return [];
  const walls = shapes.filter((s) => s.type === 'wall' && onPlan(s, planId));
  if (!walls.some(imported)) return [];
  let toOutside = 0;
  for (const o of shapes) {
    if (o.type !== 'opening' || !onPlan(o, planId) || !ENTRANCE_KINDS.includes(o.openingKind ?? 'door')) continue;
    const wall = walls.find((w) => w.id === o.parentWallId);
    const at = wall && openingPlacement(o, wall)?.center;
    const s = wall && at ? sides(wall, at, rooms) : null;
    if (s && s[0] !== s[1]) toOutside++;
  }
  if (toOutside > 0) return [];
  // Visa frames the walls with a room on one side only: the front door is in one of them.
  const outer = walls.filter((w) => {
    const c = w.coordinates as LineCoordinates | undefined;
    if (typeof c?.x1 !== 'number') return false;
    const s = sides(w, { x: (c.x1 + c.x2) / 2, y: (c.y1 + c.y2) / 2 }, rooms);
    return !!s && s[0] !== s[1];
  });
  return [
    {
      id: 'entrance',
      kind: 'entrance',
      shapeIds: outer.map((w) => w.id),
      text: {
        key: 'planReview.entrance',
        fallback: 'Ytterdörren syns inte i ritningen. Sätt in den där den sitter (Öppning › Dörr).',
      },
    },
  ];
}
