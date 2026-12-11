/**
 * Where a paste goes when the pointer is on the floor (dom 11 dec, BACKLOG move-thing-to-another-room-2026-12-11).
 * Klipp ut is a move: what was cut goes where the pointer is. Kopiera is one more: the copy goes beside the original
 * as before (Carl 30 nov, shelves into legs), unless the pointer is in another room, then there. Only things: a room or
 * a wall on the clipboard pastes as before. The spot goes through the placement rule like any move, so the paste never
 * lands in a wall or in another thing.
 */
import type { FloorMapShape } from '../../types';
import { roomAt } from '../../utils/floorZones';
import { mmToWorld } from '../core/units';
import { unionBounds } from '../geometry/bounds';
import { isUnifiedObjectShape, objectPlacement } from './objectModel';
import { EDGE_SNAP_MM } from './objectSnap';
import { setDownAt } from './crossRoom';
import { settleUnit } from './settleUnit';

type Point = { x: number; y: number };

/** The shift from where the clipboard's things stood to where the paste puts them; null = paste as before. */
export function pasteSpot(clipboard: FloorMapShape[], at: Point, wasCut: boolean, shapes: FloorMapShape[], planId: string | null): Point | null {
  if (!clipboard.length || !clipboard.every(isUnifiedObjectShape)) return null;
  const b = unionBounds(clipboard);
  if (!b) return null;
  const from = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  const there = roomAt(shapes, planId, at);
  if (!wasCut && (!there || roomAt(shapes, planId, from)?.id === there.id)) return null;
  const want = { x: at.x - from.x, y: at.y - from.y };

  // The placement rule on the things set down there: out of the walls and the things they would land in.
  const ids = new Set(clipboard.map((s) => s.id));
  const down = clipboard.map((s) => {
    const c = objectPlacement(s).center;
    return setDownAt(s, { x: c.x + want.x, y: c.y + want.y });
  });
  const [lead, ...members] = down;
  const settled = settleUnit({
    lead,
    members,
    target: objectPlacement(lead).center,
    shapes: [...shapes.filter((s) => !ids.has(s.id)), ...down],
    planId,
    attached: false,
    free: false,
    reach: { capture: mmToWorld(150), release: mmToWorld(250), edge: mmToWorld(EDGE_SNAP_MM), alongMm: EDGE_SNAP_MM },
  });
  const part = settled.parts.find((p) => p.id === lead.id);
  const was = objectPlacement(lead).center;
  return part ? { x: want.x + part.center.x - was.x, y: want.y + part.center.y - was.y } : want;
}
