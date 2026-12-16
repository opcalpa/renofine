/**
 * Put a plan read from a vector PDF onto the canvas, as ONE undo step.
 *
 * Rooms and walls go in as a single commit, rooms first in the patch list:
 * the executor's room reconciliation then runs once, on the finished wall
 * graph, and adopts each named room for the closed wall loop around it
 * (polygon and area follow the walls, name stays) instead of inventing a
 * duplicate "Rum N". Where the walls do not close a loop, the room keeps the
 * outline read from the PDF. Openings follow inside the same transaction
 * through the same command the opening tool uses, so they render in plan,
 * elevation and 3D like hand-placed ones. Fixed furnishings the architect drew
 * (wardrobes, bathtub, kitchen units) ride along in the same commit as library
 * objects at their measured size: the floor under them stays the room's, but
 * they stand on the plan, so nobody has to draw them again.
 *
 * Coordinates: the detector works in page millimetres (origin top-left of the
 * sheet). The plan's bounding-box centre lands on the view centre.
 */

import { v4 as uuidv4 } from 'uuid';
import { FloorMapShape, type LineCoordinates } from '../types';
import { useFloorMapStore } from '../store';
import { calculateFitToContent } from '../canvas/utils/fitToContent';
import { commit, transaction } from './core/executor';
import { execute } from './core/commands';
import { mmToWorld } from './core/units';
import type { ScaleCandidate } from '@/lib/vectorPlan/scale';
import type { RoomLabel } from '@/lib/vectorPlan/labels';
import { nameRooms } from '@/lib/vectorPlan/labels';
import { toPlanWalls } from '@/lib/vectorPlan/planWalls';
import type { Fixture } from '@/lib/vectorPlan/fixtureShapes';
import { classifyFixtures, type FixtureKind } from '@/lib/vectorPlan/fixtures';
import { plannerSwing } from '@/lib/vectorPlan/doorSwing';
import { getUnifiedObjectById } from '../objectLibrary';
import { buildObjectShape } from './objects/objectModel';
import { onWall } from './importOnWall';
import { hostFixtures } from '@/lib/vectorPlan/fixtureRules';
import type { PlanOpening, PlanWall } from '@/lib/vectorPlan/planWalls';
import type { FoundInImport } from './importFindings';
import { landFloorLayer, type FloorFacts, type RoomFloor } from '@/lib/vectorPlan/floorLayer';
import type { HatchArea, HatchGrid } from '@/lib/vectorPlan/hatch';
import { resolveFloorTint } from '../canvas/utils/floorMaterialColor';
import type { FloorZone } from '../types';
import type { PageLines } from '@/lib/vectorPlan/segments';
import type { ElKind, ElReading } from '@/lib/vectorPlan/symbols';
import { countElectrical, electricalShapes, readSheetElectrical } from './electricalImport';
import i18n from '@/i18n/config';
import { RAILING_HEIGHT_MM, isBoundary } from '../utils/wallKind';
import { freeRoomNumbers } from '../utils/roomName';
import { CLOSE_GAP_MM, roomGap } from './geometry/roomGaps';
import { tidyImport } from './importSelfCheck';
import { stampAsDrawn } from './importStamp';
import type { DrawingOrigin } from '../types';
import type { SheetRole } from '@/lib/vectorPlan/sheetRole';

const WALL_HEIGHT_MM = 2700;

export interface VectorImportCounts {
  rooms: number;
  walls: number;
  doors: number;
  passages: number;
  windows: number;
  objects: number;
  /** It was laid beside the drawn plan, not on it. */
  movedBeside?: boolean;
}

/** Room between the drawn plan and a drawing laid beside it. */
const BESIDE_GAP_MM = 2000;

/** World bounds of the walls and rooms already drawn on the plan, or null when there are none. */
function drawnBounds(shapes: FloorMapShape[]): { minX: number; maxX: number; minY: number; maxY: number } | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const s of shapes) {
    if (s.type !== 'wall' && s.type !== 'room') continue;
    const c = s.coordinates as { points?: { x: number; y: number }[]; x1?: number; y1?: number; x2?: number; y2?: number };
    if (c.points) for (const p of c.points) { xs.push(p.x); ys.push(p.y); }
    if (c.x1 !== undefined && c.x2 !== undefined && c.y1 !== undefined && c.y2 !== undefined) {
      xs.push(c.x1, c.x2);
      ys.push(c.y1, c.y2);
    }
  }
  if (!xs.length) return null;
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/**
 * The library object each kind becomes. An appliance the drawing does not
 * name (fridge? dishwasher?) and anything unclassified become a neutral fixture with
 * an honest name; the measured size goes on as the instance's own size.
 */
const OBJECT_FOR: Record<FixtureKind, string> = {
  wardrobe: 'furniture_wardrobe',
  bathtub: 'plumbing_bathtub',
  shower: 'plumbing_shower',
  basin: 'plumbing_sink',
  toilet: 'plumbing_toilet',
  appliance: 'imported_fixture',
  stove: 'cooktop',
  kitchen_unit: 'base_cabinet',
  kitchen_sink: 'kitchen_sink',
  stair: 'structure_stair_straight',
  chimney: 'structure_chimney',
  object: 'imported_fixture',
};

export interface VectorImportOptions {
  candidate: ScaleCandidate;
  /** The file's name: lists the import under Visning, where all it added can be taken out. */
  importName?: string;
  labels: RoomLabel[];
  /** World point the plan is centred on. */
  viewCenter: { x: number; y: number };
  /**
   * The drawing did not match the plan already drawn: lay it beside that plan,
   * never on it. On top, its rooms split and merge with the drawn ones (the demo's
   * Kök shrank from 8 to 4.4 m² in a blind review, 16 okt).
   */
  besideDrawn?: boolean;
  /** Rasterized page already in storage; becomes a locked layer under the plan. */
  underlay?: { storagePath: string; name: string; pageWidthPt: number; pageHeightPt: number };
  undoLabel: string;
  roomFallbackName: (n: number, kind?: 'balcony') => string;
  /** Furnishing kinds the person unticked in the confirmation. */
  skipFixtureKinds?: readonly FixtureKind[];
  /** The sheet's hatch by kind; lands on the rooms as their floors. */
  floor?: { areas: HatchArea[]; grid: HatchGrid };
  /** The person unticked "Golvet ur ritningen". */
  skipFloors?: boolean;
  /** The sheet's line work, for its electrical symbols. */
  lines?: PageLines;
  /** Electrical kinds the person unticked. */
  skipElKinds?: readonly ElKind[];
  /** What the folder list said the sheet is; without it, the first plan in an empty plan is the base. */
  sheetRole?: SheetRole;
}

export interface VectorImportPreview {
  plan: ReturnType<typeof toPlanWalls>;
  names: string[];
  /** The drawing gave the room no name: it got the next free "Rum N" and the import asks for one. */
  unnamed: boolean[];
  fixtureKinds: FixtureKind[];
  /** Per room, the floor and zones the hatch gives (empty without a hatch). */
  floors: RoomFloor[];
  /** Electrical symbols inside the plan, with which switch lights which lamps. */
  electrical: ElReading;
  found: Omit<FoundInImport, 'floorPatterns'>;
}

/**
 * Everything the import will place, worked out without placing it: the
 * confirmation lists these counts and the commit places exactly these, so the
 * two can never disagree.
 */
export function previewVectorImport(
  candidate: ScaleCandidate,
  labels: RoomLabel[],
  roomFallbackName: (n: number, kind?: 'balcony') => string,
  floor?: { areas: HatchArea[]; grid: HatchGrid },
  lines?: PageLines,
): VectorImportPreview {
  const { result, mmPerUnit } = candidate;
  const floors = floor ? landFloorLayer(floor.areas, floor.grid, result.rooms, mmPerUnit, labels) : [];
  const roomOutlines = result.rooms.map((r) => r.points);
  const plan = toPlanWalls(result.walls, result.doors, result.passages, roomOutlines, result.fixtures, result.bodies, result.doorReachMm, roomOutlines.filter((_, i) => result.rooms[i].kind === 'balcony'), result.drawn, result.windows, result.inkBand);
  const read = nameRooms(result.rooms, labels, mmPerUnit, roomFallbackName);
  // The reader numbers a nameless room by its own count (Rum 7, Rum 17 among 11 rooms): numbered
  // again from the lowest free number on the plan, after the rooms already drawn there.
  const unnamed = read.map((n, i) => result.rooms[i].kind !== 'balcony' && n === roomFallbackName(i + 1));
  const store = useFloorMapStore.getState();
  const drawnNames = store.shapes.filter((s) => s.type === 'room' && s.planId === (store.currentPlanId || undefined)).map((s) => s.name);
  const nextNumber = freeRoomNumbers([...drawnNames, ...read.filter((_, i) => !unnamed[i])]);
  const names = read.map((n, i) => (unnamed[i] ? roomFallbackName(nextNumber()) : n));
  const roomNames = names.map((n, i) => (unnamed[i] ? undefined : n));
  const texts = labels.map((l) => ({ text: l.text, x: l.x * mmPerUnit, y: l.y * mmPerUnit }));
  const fixtureKinds = classifyFixtures(result.fixtures, roomNames, texts).map((c) => c.kind);
  const count = (kind: string) => plan.openings.filter((o) => o.kind === kind).length;
  const electrical = lines ? readSheetElectrical(lines, plan.walls, mmPerUnit) : { symbols: [], links: [] };
  const el = countElectrical(electrical);
  return {
    plan,
    names,
    unnamed,
    fixtureKinds,
    floors,
    electrical,
    found: {
      rooms: result.rooms.length,
      walls: plan.walls.length,
      doors: count('door') + count('sliding') + count('balcony_door'),
      passages: count('passage'),
      windows: count('window'),
      balconiesWithoutDoor: plan.balconiesWithoutDoor,
      fixtures: fixtureKinds,
      floorRooms: floors.filter((f) => f.floor).length,
      floorZones: floors.reduce((n, f) => n + f.zones.length, 0),
      electrical: el.kinds,
      switchLinks: el.links,
    },
  };
}

/** One kind of thing the import places, landed on its own so the person can judge it on the plan. */
export interface ImportStage {
  id: 'rooms' | 'walls' | 'details';
  count: number;
  /** The library objects the stage lays in, so it can say which (details only). */
  objectIds?: string[];
  /** One transaction: the editor's own undo takes it back. */
  apply: () => void;
}

/** The walls and openings the reader found, drawn grey under the rooms stage (beslut L): world units. */
export interface ImportPreview {
  /** Each wall with the stretches (0–1 along it) its openings cut out, and which of them are glazed. */
  walls: { x1: number; y1: number; x2: number; y2: number; thickness: number; gaps: { t0: number; t1: number; glazed: boolean }[] }[];
}

export interface StagedVectorImport {
  /** Underlay + rooms, walls with their openings, then furnishings and electrical. Empty stages are left out. */
  stages: ImportStage[];
  preview: ImportPreview;
  movedBeside: boolean;
  /** Which rooms got a floor out of the sheet, and which. */
  roomFloors: { room: string; material: string }[];
}

/** Everything in one undo step: the import is sure of itself. */
export function commitVectorImport(opts: VectorImportOptions): VectorImportCounts {
  return planVectorImport(opts).sweep();
}

/**
 * The same import, stage by stage (BACKLOG import-one-confirm-panel): the
 * rooms and the drawing under them are placed now — names and areas cannot go
 * wrong the way walls can — and the walls and furnishings wait for the person.
 */
export function stageVectorImport(opts: VectorImportOptions): StagedVectorImport {
  const plan = planVectorImport(opts);
  plan.placeRooms();
  return { stages: plan.stages.filter((stage) => stage.id !== 'rooms' && stage.count > 0), movedBeside: plan.movedBeside, roomFloors: plan.roomFloors, preview: plan.preview };
}

function planVectorImport(opts: VectorImportOptions) {
  const { candidate, labels, viewCenter, underlay } = opts;
  const { result, mmPerUnit } = candidate;
  const store = useFloorMapStore.getState();
  const planId = store.currentPlanId || undefined;
  // Not grouped: a group makes one click select the whole plan, and a user who
  // imported a home wants to grab ONE wall. The import id only tags where the
  // shapes came from; undo is one step because the commit is one.
  const importId = `vector-import-${Date.now()}`;
  const importName = opts.importName;
  // Rev A of a new drawing: a later revision of it refines these parts (twin-drawings-accumulate).
  const origin: DrawingOrigin = { drawingId: importId, kind: 'plan', rev: 1, scale: candidate.scale };
  // What the sheet is in the home's set of drawings: the first plan in an empty plan is the base (drawings-folder-builds-the-twin).
  const sheetRole: SheetRole | undefined = opts.sheetRole ?? (store.shapes.some((s) => s.planId === planId && s.type === 'wall') ? undefined : 'base');
  const role = sheetRole ? { sheetRole } : {};

  const { plan, names, unnamed, floors, electrical } = previewVectorImport(candidate, labels, opts.roomFallbackName, opts.floor, opts.lines);

  // Centre the plan (walls + rooms) on the view.
  const xs = [...plan.walls.flatMap((w) => [w.x1, w.x2]), ...result.rooms.flatMap((r) => r.points.map((p) => p.x))];
  const ys = [...plan.walls.flatMap((w) => [w.y1, w.y2]), ...result.rooms.flatMap((r) => r.points.map((p) => p.y))];
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  let dx = viewCenter.x - mmToWorld(cx);
  let dy = viewCenter.y - mmToWorld(cy);
  const drawn = opts.besideDrawn ? drawnBounds(store.shapes.filter((s) => s.planId === planId)) : null;
  let movedBeside = false;
  if (drawn) {
    // The sheet under it counts too: a whole architect's page laid over the drawn plan hides it.
    const fx = underlay ? [...xs, 0, underlay.pageWidthPt * mmPerUnit] : xs;
    const fy = underlay ? [...ys, 0, underlay.pageHeightPt * mmPerUnit] : ys;
    const left = mmToWorld(Math.min(...fx)) + dx;
    const right = mmToWorld(Math.max(...fx)) + dx;
    const top = mmToWorld(Math.min(...fy)) + dy;
    const bottom = mmToWorld(Math.max(...fy)) + dy;
    if (left < drawn.maxX && right > drawn.minX && top < drawn.maxY && bottom > drawn.minY) {
      dx += drawn.maxX + mmToWorld(BESIDE_GAP_MM) - left;
      dy += drawn.minY - top;
      movedBeside = true;
    }
  }
  const X = (mm: number) => mmToWorld(mm) + dx;
  const Y = (mm: number) => mmToWorld(mm) + dy;

  const rooms: FloorMapShape[] = result.rooms.map((room, i) => ({
    id: uuidv4(),
    type: 'room',
    planId,
    coordinates: { points: room.points.map((p) => ({ x: X(p.x), y: Y(p.y) })) },
    name: names[i],
    area: parseFloat((room.areaMm2 / 1e6).toFixed(2)),
    zIndex: -10,
    // The drawing tells a balcony by its shape, not its name: chosen, so a renamed one stays outdoors (roomRules).
    metadata: {
      source: 'vector-pdf',
      importId,
      importName,
      origin,
      ...role,
      ...(room.kind === 'balcony' ? { roomType: 'balcony' } : {}),
      // The drawing gave no name: the import asks afterwards (import-questions-on-canvas). Not a balcony: its
      // shape already said what it is, and the question offered "WC" for it (blind review 19 okt).
      ...(unnamed[i] ? { importUnnamed: true } : {}),
    },
    ...(opts.skipFloors ? {} : floorFields(floors[i], (p) => ({ x: X(p.x), y: Y(p.y) }), importId)),
  }));

  // A balcony's outer edge is its railing, drawn as thick as the drawing has it so the m² stay.
  const railings = new Set(plan.railings);
  const walls: FloorMapShape[] = plan.walls.map((w, i) => ({
    id: uuidv4(),
    type: 'wall',
    planId,
    coordinates: { x1: X(w.x1), y1: Y(w.y1), x2: X(w.x2), y2: Y(w.y2) },
    thicknessMM: w.thicknessMm,
    heightMM: railings.has(i) ? RAILING_HEIGHT_MM : WALL_HEIGHT_MM,
    strokeColor: '#374151',
    metadata: {
      lengthMM: Math.round(Math.hypot(w.x2 - w.x1, w.y2 - w.y1)),
      importId,
      importName,
      origin,
      ...role,
      // What the drawing says, before the import tidies it: rev B is compared with this.
      readAs: { x1: X(w.x1), y1: Y(w.y1), x2: X(w.x2), y2: Y(w.y2), thicknessMM: w.thicknessMm },
      ...(railings.has(i) ? { wallKind: 'railing' } : {}),
      // How much of it the drawing draws: a low share is asked about after the import (inkShare.ts). Lines
      // only: a picture's grey print reads as no ink (09 Almas: 7 of 43 walls, the store's drawn wall among them).
      ...(!result.drawn && plan.inkShare[i] < 1 ? { inkShare: Math.round(plan.inkShare[i] * 100) / 100 } : {}),
    },
  }));

  const layer: FloorMapShape[] = underlay
    ? [
        {
          id: uuidv4(),
          type: 'image',
          planId,
          // The page at its true size: 1 pt on paper = mmPerUnit mm in the
          // building, so the layer is calibrated by construction.
          coordinates: {
            x: X(0),
            y: Y(0),
            width: mmToWorld(underlay.pageWidthPt * mmPerUnit),
            height: mmToWorld(underlay.pageHeightPt * mmPerUnit),
          },
          imageUrl: underlay.storagePath,
          // Faint: the drawing is a reference under the plan, not a second plan.
          imageOpacity: 0.2,
          locked: true,
          zIndex: Math.min(-100, ...store.shapes.map((s) => (s.zIndex ?? 0) - 1)),
          name: underlay.name,
          metadata: { source: 'vector-pdf', importId, importName, origin, ...role, scaleCalibrated: true },
        },
      ]
    : [];

  const roomNames = names.map((n, i) => (unnamed[i] ? undefined : n));
  const texts = labels.map((l) => ({ text: l.text, x: l.x * mmPerUnit, y: l.y * mmPerUnit }));
  const skip = new Set(opts.skipFixtureKinds ?? []);
  /** Furnishings hang on the walls they stand against — only when those walls were kept. */
  const details = (hosts: { planWalls: PlanWall[]; planOpenings: PlanOpening[]; walls: FloorMapShape[] }) => {
    const objects = fixtureShapes(result.fixtures, roomNames, texts, { X, Y, planId, importId, store, planWalls: hosts.planWalls, planOpenings: hosts.planOpenings, walls: hosts.walls, skip });
    const el = electricalShapes(electrical, {
      toPlan: (p) => ({ x: p.x * mmPerUnit, y: p.y * mmPerUnit }),
      mmPerPt: mmPerUnit,
      X,
      Y,
      planId,
      importId,
      zIndex: Math.max(99, ...objects.map((o) => o.zIndex ?? 0)),
      planWalls: hosts.planWalls,
      wallShapes: hosts.walls,
      skip: new Set(opts.skipElKinds ?? []),
    });
    const all = [...objects, ...el];
    for (const s of all) s.metadata = { ...s.metadata, importName, origin, ...role };
    return all;
  };
  const adds = (shapes: FloorMapShape[]) => shapes.map((shape) => ({ op: 'add' as const, shape }));
  /**
   * The import's walls as they stand on the plan now, in the drawing's mm. Laying them in makes a wall read twice one
   * (tidyImport): hung on the walls as read, a whole kitchen row pointed at a wall that was gone (blind review 16 dec).
   */
  const standing = () => {
    const shapes = useFloorMapStore.getState().shapes;
    const kept = shapes.filter((s) => s.type === 'wall' && s.metadata?.importId === importId && !isBoundary(s));
    const at = new Map(kept.map((s, i) => [s.id, i]));
    const mm = (world: number, d: number) => (world - d) / mmToWorld(1);
    return {
      walls: kept,
      planWalls: kept.map((s): PlanWall => {
        const c = s.coordinates as LineCoordinates;
        return { x1: mm(c.x1, dx), y1: mm(c.y1, dy), x2: mm(c.x2, dx), y2: mm(c.y2, dy), thicknessMm: s.thicknessMM ?? 100 };
      }),
      planOpenings: shapes.flatMap((s): PlanOpening[] => {
        const wallIndex = s.type === 'opening' && s.parentWallId ? at.get(s.parentWallId) : undefined;
        const kind = s.openingKind;
        if (wallIndex === undefined || !kind || kind === 'niche') return [];
        return [{ wallIndex, t: s.positionOnWall ?? 0.5, widthMm: Number(s.metadata?.widthMM ?? 900), kind }];
      }),
    };
  };

  let doors = 0, passages = 0, windows = 0;
  const before = new Set(useFloorMapStore.getState().shapes.map((s) => s.id));
  const finishWalls = () => {
    const placed = new Map<string, { x: number; y: number; widthMM: number; kind: string }>();
    for (const o of plan.openings) {
      const opening = execute('opening.add', {
        wallId: walls[o.wallIndex].id,
        t: o.t,
        kind: o.kind,
        widthMM: o.widthMm,
        importId,
        // The door swings the way the drawing's arc does (hinge and side read off the sheet).
        ...(o.kind === 'door' || o.kind === 'balcony_door' ? { swing: plannerSwing(o) ?? undefined } : {}),
      });
      if (!opening) continue;
      const w = plan.walls[o.wallIndex];
      placed.set(opening.id, { x: X(w.x1 + (w.x2 - w.x1) * o.t), y: Y(w.y1 + (w.y2 - w.y1) * o.t), widthMM: o.widthMm, kind: o.kind });
      if (o.kind === 'door' || o.kind === 'sliding' || o.kind === 'balcony_door') doors++;
      else if (o.kind === 'window') windows++;
      else passages++;
    }
    // A loop of imported walls the reader did not call a room still becomes
    // one in the planner. It is named like the import's own ("Rum 10")
    // instead of asking: the question arrived after the import, on top of
    // whatever came next (the US set, 2026-10-15).
    // Closing the gaps can close new loops too, so this runs after it. Such a room
    // joins the import (so its questions ask for its name), unless it is a sliver
    // between doubled walls, which is no room to ask about.
    // A wall read twice would leave a sliver room between the two: one goes first.
    tidyImport(importId);
    closeImportGaps(rooms.map((r) => r.id), planId ?? null);
    for (const shape of useFloorMapStore.getState().shapes) {
      if (shape.type !== 'room' || before.has(shape.id) || !shape.metadata?.needsNaming) continue;
      const asks = (shape.area ?? 0) >= ASK_ROOM_M2;
      execute('shape.update', {
        id: shape.id,
        updates: { metadata: { ...shape.metadata, needsNaming: undefined, importId, importName, origin, ...role, ...(asks ? { importUnnamed: true } : {}) } },
      });
    }
    const openings = [...placed].flatMap(([id, readAs]) => {
      const shape = useFloorMapStore.getState().shapes.find((s) => s.id === id);
      return shape ? [{ id, updates: { metadata: { ...shape.metadata, origin, readAs } } }] : [];
    });
    if (openings.length) execute('shapes.update', { label: opts.undoLabel, changes: openings });
    stampAsDrawn(new Set([...walls.map((w) => w.id), ...placed.keys()]), opts.undoLabel);
  };

  const placeRooms = () => {
    transaction(opts.undoLabel, () => commit(opts.undoLabel, adds([...layer, ...rooms])));
    // The stages panel lies over the bottom of the canvas: frame the plan above it.
    fitViewTo([...layer, ...rooms, ...walls], STAGES_PANEL_PX);
  };
  const detailShapes = details({ planWalls: plan.walls, planOpenings: plan.openings, walls });
  const detailCount = detailShapes.length;
  const detailIds = detailShapes.map((s) => s.metadata?.unifiedObjectId).filter((id): id is string => typeof id === 'string');
  const stages: ImportStage[] = [
    { id: 'rooms', count: rooms.length, apply: placeRooms },
    {
      id: 'walls',
      count: walls.length,
      apply: () =>
        transaction(opts.undoLabel, () => {
          commit(opts.undoLabel, adds(walls));
          finishWalls();
        }),
    },
    { id: 'details', count: detailCount, objectIds: detailIds, apply: () => transaction(opts.undoLabel, () => commit(opts.undoLabel, adds(details(standing())))) },
  ];

  const sweep = (): VectorImportCounts => {
    let objects = 0;
    // Rooms first in ONE commit: reconciliation then runs once, on the finished wall graph.
    transaction(opts.undoLabel, () => {
      commit(opts.undoLabel, adds([...layer, ...rooms, ...walls]));
      finishWalls();
      const shapes = details(standing());
      objects = shapes.length;
      commit(opts.undoLabel, adds(shapes));
    });
    fitViewTo([...layer, ...rooms, ...walls]);
    return { rooms: rooms.length, walls: walls.length, doors, passages, windows, objects, movedBeside };
  };

  // The rooms that get a floor out of the sheet, said in the rooms stage so the floor is confirmed with them.
  const roomFloors = rooms.filter((r) => r.surfaceLabel).map((r) => ({ room: r.name ?? '', material: r.surfaceLabel! }));
  // What the rooms grew out of, shown under the rooms stage so a room that runs out through a gap can be seen.
  const line = (w: FloorMapShape) => w.coordinates as { x1: number; y1: number; x2: number; y2: number };
  const preview: ImportPreview = {
    walls: walls.map((w, i) => {
      const { x1, y1, x2, y2 } = line(w);
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const gaps = plan.openings
        .filter((o) => o.wallIndex === i)
        .map((o) => {
          const half = mmToWorld(o.widthMm) / 2 / len;
          return { t0: Math.max(0, o.t - half), t1: Math.min(1, o.t + half), glazed: o.kind === 'window' || o.kind === 'balcony_door' };
        })
        .sort((g, h) => g.t0 - h.t0);
      return { x1, y1, x2, y2, thickness: mmToWorld(w.thicknessMM ?? 100), gaps };
    }),
  };
  return { stages, placeRooms, sweep, movedBeside, roomFloors, preview };
}

/**
 * A room's floor as the fields Golvdetaljer writes: the same material,
 * pattern and state a person would pick there, so the panel, the floor legend
 * and 3D read an imported floor exactly like a hand-set one.
 */
export function floorFields(
  floor: RoomFloor | undefined,
  toWorld: (p: { x: number; y: number }) => { x: number; y: number },
  importId?: string,
): Partial<FloorMapShape> {
  if (!floor || (!floor.floor && !floor.zones.length)) return {};
  const facts = (f: FloorFacts) => ({ material: f.material, tint: resolveFloorTint(f.material), pattern: f.pattern, state: f.state });
  const own = floor.floor ? facts(floor.floor) : null;
  const zones: FloorZone[] = floor.zones.map((z) => ({ id: uuidv4(), points: z.points.map(toWorld), label: zoneLabel(z), ...facts(z.facts), ...(importId ? { importId } : {}) }));
  return {
    // A sheet that says nothing about the material (a bare grey tone) leaves the
    // room's own material alone and only says what happens to the floor.
    ...(own?.material ? { surfaceLabel: own.material, surfaceTint: own.tint, surfacePattern: own.pattern } : {}),
    ...(own?.state ? { floorState: own.state } : {}),
    ...(zones.length ? { floorZones: zones } : {}),
  };
}

/**
 * The zone's name says why it is there, so nobody has to guess what a grey
 * patch in the living room is (Carl 2026-10-14). A name written in the zone
 * wins; otherwise what the sheet shows: a patch where something comes out, or
 * a part relaid to match.
 */
export function zoneLabel(zone: RoomFloor['zones'][number]): string | null {
  const { reason, place } = zone.why;
  if (place) return place.charAt(0).toUpperCase() + place.slice(1).toLowerCase();
  if (reason === 'patch') return i18n.t('floorDetails.zone.reason.patch', 'Lagning där vägg eller skåp tas bort');
  if (reason === 'matching') return i18n.t('floorDetails.zone.reason.matching', 'Nytt golv som ser ut som resten');
  // Another floor says what it is by its material; a name would only repeat it.
  return null;
}

function fixtureShapes(
  fixtures: Fixture[],
  roomNames: (string | undefined)[],
  texts: { text: string; x: number; y: number }[],
  at: {
    X: (mm: number) => number;
    Y: (mm: number) => number;
    planId: string | undefined;
    importId: string;
    store: ReturnType<typeof useFloorMapStore.getState>;
    /** The walls in mm and the shapes made from them, index for index. */
    planWalls: PlanWall[];
    /** The plan's openings on those walls: nothing is put with its back in a doorway. */
    planOpenings: PlanOpening[];
    walls: FloorMapShape[];
    skip: ReadonlySet<FixtureKind>;
  },
): FloorMapShape[] {
  const classes = classifyFixtures(fixtures, roomNames, texts);
  // How that sort of thing stands (docs/placeringsregler.md), not only what its box says.
  const hosts = hostFixtures(fixtures, classes.map((c) => c.kind), at.planWalls, at.planOpenings);
  let z = Math.max(0, ...at.store.shapes.filter((s) => s.type !== 'room').map((s) => s.zIndex ?? 0), 99);
  return fixtures.flatMap((f, i) => {
    if (at.skip.has(classes[i].kind)) return [];
    const def = getUnifiedObjectById(classes[i].objectId ?? OBJECT_FOR[classes[i].kind]) ?? getUnifiedObjectById(OBJECT_FOR[classes[i].kind]);
    if (!def) return [];
    // The library's width runs along the object's own x axis: lay it along the
    // long side — except a wall-hung toilet's, which runs out from the wall.
    // A building part read from its own drawing (a stair) comes at its own size and turn, on no wall.
    const host = hosts[i];
    const across = !host && f.rounded;
    const width = f.part?.across ?? host?.width ?? (across ? Math.min(f.w, f.h) : Math.max(f.w, f.h));
    const depth = f.part?.along ?? host?.depth ?? (across ? Math.max(f.w, f.h) : Math.min(f.w, f.h));
    const rotation = f.part?.rotationDeg ?? (across ? (f.rotationDeg + 90) % 180 : f.rotationDeg);
    const built = buildObjectShape(def, { x: at.X(f.x), y: at.Y(f.y) }, rotation, at.planId, null, ++z);
    const shape = onWall(built, host, at.walls);
    return [{
      ...shape,
      // An appliance its code names (K/F) is called what the library calls it; the rest by their kind.
      name: classes[i].kind === 'appliance' && classes[i].objectId && def.nameKey ? i18n.t(def.nameKey, def.name) : i18n.t(classes[i].labelKey, classes[i].label),
      metadata: {
        ...shape.metadata,
        customWidthMM: Math.round(width),
        customDepthMM: Math.round(depth),
        depth: Math.round(depth),
        source: 'vector-pdf',
        importId: at.importId,
        fixtureKind: classes[i].kind,
      },
    }];
  });
}

/** Frame the new plan, the same fit the zoom cluster's "Anpassa till ritningen" uses. */
function fitViewTo(shapes: FloorMapShape[], reserveBottom = 0) {
  const canvas = document.querySelector<HTMLElement>('[data-testid="editor-v2-canvas"]');
  const width = canvas?.clientWidth || window.innerWidth;
  const height = canvas?.clientHeight || window.innerHeight;
  const fitted = calculateFitToContent(shapes, width, Math.max(200, height - reserveBottom));
  if (fitted) useFloorMapStore.getState().setViewState(fitted);
}

/** A loop the walls close that the drawing did not name is asked about from this size; smaller is a sliver. */
export const ASK_ROOM_M2 = 2;

/** Height the stages panel takes at the bottom of the canvas (its card + margin). */
const STAGES_PANEL_PX = 230;

/** A gap wider than this is open floor, not a passage: left for the person to judge. */
const MAX_BOUNDARY_MM = 2500;
/** Gaps closed per room before giving up (a room with more is not one room). */
const MAX_GAPS_PER_ROOM = 6;

/**
 * No free rooms out of the import (room-boundaries-and-free-rooms step 1): a
 * room whose walls do not meet gets its slips closed and a room boundary
 * across each passage left open, until its loop closes and the reconciler
 * binds it — so it follows the walls from the start.
 */
export function closeImportGaps(roomIds: string[], planId: string | null) {
  for (const id of roomIds) {
    for (let i = 0; i < MAX_GAPS_PER_ROOM; i++) {
      const shapes = useFloorMapStore.getState().shapes;
      const room = shapes.find((s) => s.id === id);
      if (!room || room.metadata?.boundToWalls) break;
      const gap = roomGap(room, shapes, planId);
      if (!gap) break;
      // Only a drawing slip is closed with the walls; anything wider may be a passage, so it gets a boundary.
      if (gap.close && gap.mm <= CLOSE_GAP_MM) execute('shapes.update', { label: 'Stäng glappet', changes: gap.close });
      else if (gap.ends.length === 2 && gap.mm <= MAX_BOUNDARY_MM) execute('wall.draw', { points: gap.ends, wallKind: 'boundary' });
      else break;
    }
  }
}
