/**
 * The rooms a visitor described in the guide, drawn on her sheet when the planner opens (F205).
 *
 * The guide asked for "Badrum, 2,4 × 1,8 m"; "Börja rita" then opened the Vasastan demo flat, and
 * her bathroom was nowhere. Now the room is there as if she had drawn it with the room tool: walls
 * one thickness apart around the inside she gave, the room inside them carrying her name. Rooms
 * already on the plan by that name are not drawn twice (a reload, a second visit to the guide).
 */
import { useFloorMapStore } from '../../store';
import { getAdminDefaults } from '../../canvas/constants';
import type { FloorMapShape } from '../../types';
import { execute, transaction } from '../core/commands';
import { mmToWorld, worldToMm } from '../core/units';
import { unionBounds } from '../geometry/bounds';
import type { DraftRoom } from './demoDraft';

type Point = { x: number; y: number };

/** Air between two rooms laid out side by side, and between them and what is drawn. */
const GAP_MM = 1000;

export interface DraftRoomLoop {
  name: string;
  widthMm: number;
  depthMm: number;
  /** The walls' centre lines, mm, clockwise from the top left. */
  corners: Point[];
}

const key = (name: string) => name.trim().toLocaleLowerCase();

/**
 * Where each missing room goes, in mm: left to right from the origin, or to the right of what is
 * drawn already (its bounds in mm). The inside is what she typed; the centre lines lie half a wall
 * further out on every side, like the room tool's typed measure.
 */
export function draftRoomLoops(
  rooms: DraftRoom[],
  wallMm: number,
  drawn: { names: string[]; bounds: { minX: number; maxX: number; minY: number } | null },
): DraftRoomLoop[] {
  const seen = new Set(drawn.names.map(key));
  let x = drawn.bounds ? drawn.bounds.maxX + GAP_MM : 0;
  const y = drawn.bounds ? drawn.bounds.minY : 0;
  const out: DraftRoomLoop[] = [];
  for (const room of rooms) {
    const name = room.name.trim();
    if (!name || seen.has(key(name)) || !(room.widthMm > 0) || !(room.depthMm > 0)) continue;
    seen.add(key(name));
    const w = room.widthMm + wallMm;
    const d = room.depthMm + wallMm;
    out.push({
      name,
      widthMm: room.widthMm,
      depthMm: room.depthMm,
      corners: [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + d },
        { x, y: y + d },
      ],
    });
    x += w + GAP_MM;
  }
  return out;
}

/** Draw the guide's rooms on the current plan as one step; returns the rooms drawn. */
export function drawDraftRooms(rooms: DraftRoom[]): DraftRoomLoop[] {
  const store = useFloorMapStore.getState();
  const plan = store.currentPlanId;
  const onPlan = store.shapes.filter((s) => !s.planId || s.planId === plan);
  const bounds = unionBounds(onPlan.filter((s) => s.type === 'wall' || s.type === 'room'));
  const loops = draftRoomLoops(rooms, getAdminDefaults().wallThicknessMM, {
    names: onPlan.filter((s) => s.type === 'room' && s.name).map((s) => s.name as string),
    bounds: bounds ? { minX: worldToMm(bounds.minX), maxX: worldToMm(bounds.maxX), minY: worldToMm(bounds.minY) } : null,
  });
  if (loops.length === 0) return [];
  transaction('Rita rummen från guiden', () => {
    for (const loop of loops) {
      const before = new Set(useFloorMapStore.getState().shapes.filter((s) => s.type === 'room').map((s) => s.id));
      const corners = loop.corners.map((p) => ({ x: mmToWorld(p.x), y: mmToWorld(p.y) }));
      execute('wall.draw', { points: [...corners, corners[0]] });
      // The wall loop's own room (the reconciler made it); she named it in the guide, so no naming question.
      const room: FloorMapShape | undefined = useFloorMapStore
        .getState()
        .shapes.find((s) => s.type === 'room' && !before.has(s.id));
      if (room) {
        execute('shape.update', { id: room.id, updates: { name: loop.name, metadata: { ...room.metadata, needsNaming: false } } });
      }
    }
  });
  return loops;
}
