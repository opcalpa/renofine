/**
 * Put one sheet of a drawing set on the plan that is already there: the
 * flooring sheet's floors land on the rooms the layout sheet made, and nothing
 * else changes (BACKLOG `import-hatch-as-floor-layer`, `plan-sheets-as-filters`).
 *
 * The sheet is read at the chosen scale, shifted onto the plan by its walls
 * (`register.ts`), and the floor layer lands on the plan's own rooms. One
 * undo step. A sheet whose walls do not land on the plan's is not offered.
 */
import type { FloorMapShape } from '../types';
import { execute } from './core/commands';
import { transaction } from './core/executor';
import { mmToWorld, worldToMm } from './core/units';
import { landFloorLayer, type RoomFloor } from '@/lib/vectorPlan/floorLayer';
import type { HatchArea, HatchGrid } from '@/lib/vectorPlan/hatch';
import type { RoomLabel } from '@/lib/vectorPlan/labels';
import { REGISTER_MIN_FIT, registerSheet } from '@/lib/vectorPlan/register';
import type { ScaleCandidate } from '@/lib/vectorPlan/scale';
import { floorFields } from './vectorImport';

type Pt = { x: number; y: number };

export interface FloorOverlayPreview {
  /** Plan mm = sheet mm + shift. */
  shift: { dx: number; dy: number };
  fit: number;
  rooms: { id: string; floor: RoomFloor }[];
  floorRooms: number;
  floorZones: number;
}

const planWallsMm = (shapes: FloorMapShape[]) =>
  shapes
    .filter((s) => s.type === 'wall')
    .map((s) => {
      const c = s.coordinates as { x1: number; y1: number; x2: number; y2: number };
      return { x1: worldToMm(c.x1), y1: worldToMm(c.y1), x2: worldToMm(c.x2), y2: worldToMm(c.y2) };
    });

/** What the sheet's floor would do to this plan's rooms, or null when it does not fit the plan. */
export function previewFloorOverlay(
  candidate: ScaleCandidate,
  floor: { areas: HatchArea[]; grid: HatchGrid },
  labels: RoomLabel[],
  planShapes: FloorMapShape[],
): FloorOverlayPreview | null {
  const rooms = planShapes.filter((s) => s.type === 'room' && (s.coordinates as { points?: Pt[] }).points?.length);
  if (!rooms.length || !floor.areas.length) return null;
  const reg = registerSheet(candidate.result.walls, planWallsMm(planShapes));
  if (!reg || reg.fit < REGISTER_MIN_FIT) return null;
  const inSheet = rooms.map((r) => ({
    points: (r.coordinates as { points: Pt[] }).points.map((p) => ({ x: worldToMm(p.x) - reg.dx, y: worldToMm(p.y) - reg.dy })),
  }));
  const floors = landFloorLayer(floor.areas, floor.grid, inSheet, candidate.mmPerUnit, labels);
  const landed = rooms.map((r, i) => ({ id: r.id, floor: floors[i] })).filter((r) => r.floor.floor || r.floor.zones.length);
  if (!landed.length) return null;
  return {
    shift: { dx: reg.dx, dy: reg.dy },
    fit: reg.fit,
    rooms: landed,
    floorRooms: landed.filter((r) => r.floor.floor).length,
    floorZones: landed.reduce((n, r) => n + r.floor.zones.length, 0),
  };
}

/**
 * Lay the floors on the rooms, one undo step. A room's own floor is replaced
 * (that is what the sheet says); zones drawn by hand stay and the sheet's are
 * added beside them.
 */
export function commitFloorOverlay(preview: FloorOverlayPreview, planShapes: FloorMapShape[], undoLabel: string): number {
  const toWorld = (p: Pt) => ({ x: mmToWorld(p.x + preview.shift.dx), y: mmToWorld(p.y + preview.shift.dy) });
  transaction(undoLabel, () => {
    for (const { id, floor } of preview.rooms) {
      const room = planShapes.find((s) => s.id === id);
      const updates = floorFields(floor, toWorld);
      if (updates.floorZones && room?.floorZones?.length) updates.floorZones = [...room.floorZones, ...updates.floorZones];
      execute('shape.update', { id, updates });
    }
  });
  return preview.rooms.length;
}
