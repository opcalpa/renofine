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
import { commit, transaction } from './core/executor';
import { mmToWorld, worldToMm } from './core/units';
import { landFloorLayer, type RoomFloor } from '@/lib/vectorPlan/floorLayer';
import type { HatchArea, HatchGrid } from '@/lib/vectorPlan/hatch';
import type { RoomLabel } from '@/lib/vectorPlan/labels';
import { REGISTER_MIN_FIT, registerSheet } from '@/lib/vectorPlan/register';
import type { ScaleCandidate } from '@/lib/vectorPlan/scale';
import { floorFields } from './vectorImport';
import { saveRoomFinishToDb } from '../utils/roomFinish';
import type { PageLines } from '@/lib/vectorPlan/segments';
import type { ElReading } from '@/lib/vectorPlan/symbols';
import type { PlanWall } from '@/lib/vectorPlan/planWalls';
import { countElectrical, electricalShapes, readSheetElectrical } from './electricalImport';
import { landByPosition, landZones } from './importMerge';

/** Half a cabinet module: an object of the same kind this close is the one already there. */
const SAME_SPOT_MM = 300;

type Pt = { x: number; y: number };

export interface FloorOverlayPreview {
  /** Plan mm = sheet mm + shift. */
  shift: { dx: number; dy: number };
  fit: number;
  mmPerPt: number;
  rooms: { id: string; floor: RoomFloor }[];
  floorRooms: number;
  floorZones: number;
  /** Electrical symbols on the sheet, in its own page points. */
  electrical: ElReading;
  /** How many electrical symbols, and lamps reached by a switch. */
  elSymbols: number;
  elLinks: number;
}

const wallShapes = (shapes: FloorMapShape[]) => shapes.filter((s) => s.type === 'wall');

const planWallsMm = (shapes: FloorMapShape[]): PlanWall[] =>
  wallShapes(shapes).map((s) => {
    const c = s.coordinates as { x1: number; y1: number; x2: number; y2: number };
    return { x1: worldToMm(c.x1), y1: worldToMm(c.y1), x2: worldToMm(c.x2), y2: worldToMm(c.y2), thicknessMm: s.thicknessMM ?? 100 };
  });

/**
 * What the sheet would add to this plan — floors on its rooms, electrical on
 * its walls and ceiling — or null when the sheet does not fit the plan or
 * brings neither.
 */
export function previewFloorOverlay(
  candidate: ScaleCandidate,
  floor: { areas: HatchArea[]; grid: HatchGrid },
  labels: RoomLabel[],
  planShapes: FloorMapShape[],
  lines?: PageLines,
): FloorOverlayPreview | null {
  if (!wallShapes(planShapes).length) return null;
  const reg = registerSheet(candidate.result.walls, planWallsMm(planShapes));
  if (!reg || reg.fit < REGISTER_MIN_FIT) return null;
  const rooms = planShapes.filter((s) => s.type === 'room' && (s.coordinates as { points?: Pt[] }).points?.length);
  const inSheet = rooms.map((r) => ({
    points: (r.coordinates as { points: Pt[] }).points.map((p) => ({ x: worldToMm(p.x) - reg.dx, y: worldToMm(p.y) - reg.dy })),
  }));
  const floors = floor.areas.length && rooms.length ? landFloorLayer(floor.areas, floor.grid, inSheet, candidate.mmPerUnit, labels) : [];
  const landed = floors.map((f, i) => ({ id: rooms[i].id, floor: f })).filter((r) => r.floor.floor || r.floor.zones.length);
  const electrical = lines ? readSheetElectrical(lines, candidate.result.walls, candidate.mmPerUnit) : { symbols: [], links: [] };
  if (!landed.length && !electrical.symbols.length) return null;
  return {
    shift: { dx: reg.dx, dy: reg.dy },
    fit: reg.fit,
    mmPerPt: candidate.mmPerUnit,
    rooms: landed,
    floorRooms: landed.filter((r) => r.floor.floor).length,
    floorZones: landed.reduce((n, r) => n + r.floor.zones.length, 0),
    electrical,
    elSymbols: electrical.symbols.length,
    elLinks: countElectrical(electrical).links,
  };
}

/**
 * Lay the floors on the rooms and the electrical on the walls, one undo step. A room's own floor is replaced
 * (that is what the sheet says); zones drawn by hand stay and the sheet's are
 * added beside them.
 */
export function commitFloorOverlay(
  preview: FloorOverlayPreview,
  planShapes: FloorMapShape[],
  undoLabel: string,
  planId?: string,
  importName?: string,
): { rooms: number; electrical: number } {
  const toWorld = (p: Pt) => ({ x: mmToWorld(p.x + preview.shift.dx), y: mmToWorld(p.y + preview.shift.dy) });
  const importId = `sheet-import-${Date.now()}`;
  const read = electricalShapes(preview.electrical, {
    toPlan: (p) => ({ x: p.x * preview.mmPerPt + preview.shift.dx, y: p.y * preview.mmPerPt + preview.shift.dy }),
    mmPerPt: preview.mmPerPt,
    X: mmToWorld,
    Y: mmToWorld,
    planId,
    importId,
    zIndex: Math.max(99, ...planShapes.filter((s) => s.type !== 'room').map((s) => s.zIndex ?? 0)),
    planWalls: planWallsMm(planShapes),
    wallShapes: wallShapes(planShapes),
  });
  // A sheet laid on the plan you have is a layer of it (drawings-folder-builds-the-twin): Lager says what it gave.
  for (const s of read) s.metadata = { ...s.metadata, importName, sheetRole: 'layer' };
  // Koppla före skapa: the same sheet read again, or a lamp already drawn there, updates instead of doubling.
  const el = landByPosition(read, planShapes, mmToWorld(SAME_SPOT_MM));
  transaction(undoLabel, () => {
    if (el.add.length) commit(undoLabel, el.add.map((shape) => ({ op: 'add' as const, shape })));
    for (const u of el.update) execute('shape.update', u);
    for (const { id, floor } of preview.rooms) {
      const room = planShapes.find((s) => s.id === id);
      const updates = floorFields(floor, toWorld, importId);
      // Which sheet gave the room its floor: not the room's import (removing the sheet must not remove the room).
      if (floor.floor) updates.metadata = { ...room?.metadata, floorFrom: { importId, name: importName ?? null } };
      if (updates.floorZones && room?.floorZones?.length) updates.floorZones = landZones(room.floorZones, updates.floorZones, mmToWorld(SAME_SPOT_MM));
      execute('shape.update', { id, updates });
      // A room linked to its record keeps its floor there too (Golvdetaljer does
      // the same), or the record's empty floor_spec would wipe it on reload.
      const own = floor.floor;
      if (room?.roomId && own && (own.material || own.state)) {
        void saveRoomFinishToDb(room.roomId, {
          floor: {
            ...(own.material ? { material: own.material, specification: own.pattern === 'herringbone' ? 'fiskben' : undefined } : {}),
            ...(own.state ? { state: own.state } : {}),
          },
        });
      }
    }
  });
  return { rooms: preview.rooms.length, electrical: el.add.length + el.update.length };
}
