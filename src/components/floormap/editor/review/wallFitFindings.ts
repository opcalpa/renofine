/**
 * Something on a wall that does not fit the wall (object-too-big-for-wall-2026-12-07, Carl 7 dec: the mirror wider
 * than the bathroom wall). The programme never shrinks a thing by itself: a 1 200 mirror that silently became 870 would
 * lie about what was bought (dom 1 dec, outside the tolerance is an intent). So it is a question in "Se över ritningen",
 * one per thing hung on a wall, and Rätta fits it: moved in when it only sticks out past an end, made as wide as the wall when it
 * is wider.
 *
 * What the wall offers is the room's own edge along it: a room lives inside its walls (Carl 19 okt), so its edge is
 * the inside you can hang something on, corner to corner.
 */
import type { FloorMapShape } from '../../types';
import type { ShapeUpdateParams } from '../core/commands';
import { worldPerMm } from '../core/units';
import { getObjectDef, worldFromWallRelative } from '../objects/objectModel';
import { objectSizeUpdates } from '../objects/objectSize';
import { roomOf } from '../../utils/siblings';
import type { Finding } from './planReview';

/** Less than this past the room's edge is a drawing's rounding, not a thing through the wall. */
const SLACK_MM = 30;
/**
 * Only what hangs on the wall (a mirror, a wall unit, a shelf, a picture): a thing on the floor beside a wall's end
 * stands where an import or a hand put it, often past an opening (7 dec: every floor case in Carl's Layout import
 * was a rounding or a tub between two walls, never a thing through a wall).
 */
const HANGS_FROM_MM = 300;
/** How far off the wall's centre line, beyond half its thickness, a room edge may lie and still be its inside. */
const REACH_MM = 40;

type Line = { x1: number; y1: number; x2: number; y2: number };

/** The room's inside along the wall, in mm from the wall's start: where its edges on that wall begin and end. */
export function insideAlong(wall: FloorMapShape, room: FloorMapShape): { a: number; b: number } | null {
  const c = wall.coordinates as Line;
  const pts = (room.coordinates as { points?: { x: number; y: number }[] }).points;
  if (typeof c?.x1 !== 'number' || !pts || pts.length < 3) return null;
  const ppm = worldPerMm();
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (!len) return null;
  const ux = (c.x2 - c.x1) / len;
  const uy = (c.y2 - c.y1) / len;
  const reach = ((wall.thicknessMM ?? 0) / 2 + REACH_MM) * ppm;
  const off = (p: { x: number; y: number }) => Math.abs((p.x - c.x1) * -uy + (p.y - c.y1) * ux);
  const at = (p: { x: number; y: number }) => ((p.x - c.x1) * ux + (p.y - c.y1) * uy) / ppm;
  let a = Infinity;
  let b = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    if (off(p) > reach || off(q) > reach) continue;
    a = Math.min(a, at(p), at(q));
    b = Math.max(b, at(p), at(q));
  }
  return b - a > SLACK_MM ? { a, b } : null;
}

export function wallFitFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const out: Finding[] = [];
  for (const s of shapes) {
    const rel = s.wallRelative;
    if (!rel?.wallId || !s.metadata?.isUnifiedObject || s.hidden || s.locked) continue;
    if ((rel.elevationBottom ?? 0) < HANGS_FROM_MM) continue;
    if (planId && s.planId && s.planId !== planId) continue;
    const wall = shapes.find((w) => w.id === rel.wallId && w.type === 'wall');
    const room = roomOf(s, shapes);
    const inside = wall && room ? insideAlong(wall, room) : null;
    if (!wall || !inside) continue;
    const start = rel.distanceFromWallStart;
    const end = start + rel.width;
    const span = inside.b - inside.a;
    const past = Math.max(0, inside.a - start) + Math.max(0, end - inside.b);
    if (past <= SLACK_MM) continue;

    const wider = rel.width > span + SLACK_MM;
    const width = wider ? Math.floor(span) : rel.width;
    const fitStart = wider ? inside.a : Math.min(Math.max(start, inside.a), inside.b - rel.width);
    const moved = { ...s, wallRelative: { ...rel, distanceFromWallStart: fitStart } } as FloorMapShape;
    const updates = (wider ? objectSizeUpdates(moved, { width }, shapes, { along: 'start' }) : null) ?? placeAt(moved, wall);
    if (!updates) continue;
    const name = s.name || getObjectDef(s)?.name || 'Saken';
    const mm = Math.round(wider ? rel.width - span : past).toLocaleString('sv-SE');
    const change: ShapeUpdateParams = { id: s.id, updates };
    out.push({
      id: `wallFit:${s.id}`,
      kind: 'wallFit',
      shapeIds: [s.id],
      text: wider
        ? {
            key: 'planReview.wallFitWider',
            fallback: '{{name}} är {{mm}} mm bredare än väggen den sitter på. Rätta gör den lika bred som väggen.',
            vars: { name, mm },
          }
        : {
            key: 'planReview.wallFitPast',
            fallback: '{{name}} går {{mm}} mm förbi väggens ände. Rätta flyttar in den på väggen.',
            vars: { name, mm },
          },
      fix: { label: 'Passa in på väggen', changes: [change] },
      fixText: { key: 'planReview.wallFitFix', fallback: 'Passa in på väggen' },
    });
  }
  return out;
}

/** The thing at its wall-relative place: the same centre and coordinates a move along the wall writes. */
function placeAt(shape: FloorMapShape, wall: FloorMapShape): Partial<FloorMapShape> | null {
  const rel = shape.wallRelative!;
  const placed = worldFromWallRelative(rel, wall);
  if (!placed) return null;
  const { center } = placed;
  return {
    wallRelative: rel,
    metadata: { ...shape.metadata, placementX: center.x, placementY: center.y },
    coordinates: { points: [{ x: center.x, y: center.y }, { x: center.x + 1, y: center.y + 1 }] },
  };
}
