/**
 * Named editor commands with JSON-serializable params.
 *
 * This registry is the programmatic surface of the editor: UI tools call it,
 * and Renaida will call the same commands later. Every command validates its
 * params, builds patches, and commits them through the executor.
 */

import { v4 as uuidv4 } from 'uuid';
import { FloorMapShape, ImageCoordinates, LineCoordinates } from '../../types';
import { getAdminDefaults } from '../../canvas/constants';
import { commit, getShapes, transaction, withRoomsStaying } from './executor';
import { Patch, makeUpdatePatch } from './patches';
import { isOpeningType } from '../../utils/wallSnap';
import { mmToWorld, worldToMm } from './units';
import { checkLengthMm } from './lengthGuard';
import { wallUnder } from '../geometry/wallOverlap';
import { toast } from 'sonner';
import i18n from '@/i18n/config';
import { WALL_WELD_MM } from '../geometry/wallGraph';
import { mergeWalls, straightOnFrom } from '../geometry/wallMerge';
import { constrainWallDrag, projectOnLine, seatOnWallLine, setWallLength, stretchMove, teeStemsOn, wallsDragged } from '../geometry/wallStretch';
import { thicknessShift } from '../geometry/wallThickness';
import { wallTopFields, wallTopOf, type WallTop } from '../geometry/wallTop';
import { faceToCentreMm } from '../geometry/faceLength';
import type { WorktopSpec } from '../../elevation/worktops';
import { splitObjectAt } from '../objects/splitObject';
import { RESCALE_MAX, RESCALE_MIN, rescalePatches } from './planRescale';
import {
  wallFrame,
  openingPlacement,
  projectOntoWall,
  clampPosition,
  goesToCeiling,
  hasSill,
  openingCeilingMM,
  openingHeights,
  OPENING_DEFAULT_WIDTH_MM,
  openingMaxWidthMM,
} from '../geometry/openingGeometry';
import { useFloorMapStore } from '../../store';
import { selectionOps, turnedObjectPatch } from './selectionOps';
import {
  buildObjectShape,
  getObjectDef,
  isUnifiedObjectShape,
  objectPlacement,
} from '../objects/objectModel';
import { getUnifiedObjectById } from '../../objectLibrary';
import { withHostedDescendants } from '../objects/objectHost';
import { wallsOnlyBounding } from '../geometry/roomWalls';
import { BOUNDARY_THICKNESS_MM } from '../../utils/wallKind';
import { asNew, phaseForNew } from '../phase';
import { isPhasingOn } from '../phaseState';

export interface Point {
  x: number;
  y: number;
}

export const JUNCTION_EPSILON = 0.5; // world units (= 5 mm at standard scale)

/** Shortest calibration segment we trust, in world units. Below this the
 *  factor is dominated by the imprecision of the two clicks. */
export const CALIBRATE_MIN_SPAN = 4;
/** Sane bounds for the typed real-world length: 1 cm to 100 m. */
export const CALIBRATE_MIN_MM = 10;
export const CALIBRATE_MAX_MM = 100_000;

export interface WallDrawParams {
  /** Polyline vertices in world coords; N points → N-1 wall segments. */
  points: Point[];
  thicknessMM?: number;
  heightMM?: number;
  /** 'boundary': a room boundary (Dela rum), drawn as a line, no wall. */
  wallKind?: 'boundary';
}

export interface ShapeMoveParams {
  ids: string[];
  dx: number;
  dy: number;
  /** Walls outside `ids` joined when the drag began; only these stretch. Empty: the selection moves alone. */
  joined?: string[];
}

export interface JunctionMoveParams {
  at: Point;
  to: Point;
}

export interface ShapeDeleteParams {
  ids: string[];
  /** Set once the room-deletion intent dialog has resolved, so the command
   *  proceeds instead of re-opening the dialog. */
  confirmed?: boolean;
}

export interface ShapeUpdateParams {
  id: string;
  updates: Partial<FloorMapShape>;
}

export interface WallSetLengthParams {
  id: string;
  lengthMM: number;
  /** Which endpoint stays fixed. Default 'start'. */
  anchor?: 'start' | 'end';
}

function planId(): string | undefined {
  return useFloorMapStore.getState().currentPlanId || undefined;
}

/**
 * Openings carry no world geometry — moving one slides it along its host
 * wall by projecting the moved center back onto the wall.
 */
function slideOpening(shape: FloorMapShape, dx: number, dy: number, shapes: FloorMapShape[]): Partial<FloorMapShape> {
  const wall = shapes.find((s) => s.id === shape.parentWallId);
  if (!wall) return {};
  const frame = wallFrame(wall);
  const placement = openingPlacement(shape, wall);
  if (!frame || !placement) return {};
  const moved = { x: placement.center.x + dx, y: placement.center.y + dy };
  const { t } = projectOntoWall(moved, frame);
  return { positionOnWall: clampPosition(t, placement.widthWorld, frame) };
}

function translateCoordinates(shape: FloorMapShape, dx: number, dy: number): Partial<FloorMapShape> {
  const c = shape.coordinates as unknown as Record<string, unknown>;
  if ('x1' in c) {
    const lc = shape.coordinates as LineCoordinates;
    return { coordinates: { x1: lc.x1 + dx, y1: lc.y1 + dy, x2: lc.x2 + dx, y2: lc.y2 + dy } };
  }
  if ('points' in c) {
    const points = (c.points as Point[]).map((p) => ({ x: p.x + dx, y: p.y + dy }));
    // A room's floor zones travel with it.
    const floorZones = shape.floorZones?.map((z) => ({ ...z, points: z.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) }));
    return { coordinates: { ...(c as object), points } as FloorMapShape['coordinates'], ...(floorZones ? { floorZones } : {}) };
  }
  if ('left' in c) {
    return { coordinates: { ...(c as object), left: (c.left as number) + dx, top: (c.top as number) + dy } as FloorMapShape['coordinates'] };
  }
  if ('cx' in c) {
    return { coordinates: { ...(c as object), cx: (c.cx as number) + dx, cy: (c.cy as number) + dy } as FloorMapShape['coordinates'] };
  }
  if ('x' in c) {
    return { coordinates: { ...(c as object), x: (c.x as number) + dx, y: (c.y as number) + dy } as FloorMapShape['coordinates'] };
  }
  return {};
}

export function isWall(shape: FloorMapShape): boolean {
  return shape.type === 'wall' && !!(shape.coordinates as LineCoordinates) && 'x1' in (shape.coordinates as object);
}

/** An opening, elevation shape or wall-mounted object whose host is one of `wallIds`. */
export function isHungOnWall(shape: FloorMapShape, wallIds: Set<string>): boolean {
  return (
    (shape.parentWallId !== undefined && wallIds.has(shape.parentWallId)) ||
    (shape.attachedToWall !== undefined && wallIds.has(shape.attachedToWall)) ||
    (shape.wallRelative?.wallId !== undefined && wallIds.has(shape.wallRelative.wallId))
  );
}

/**
 * Hung on a removed wall only by its place along it and standing on the floor (a base cabinet, a bed, a radiator
 * set against it): it has its own place on the floor and stays. Openings, what is drawn on the wall itself and what
 * is mounted up on it (a wall cabinet, a mirror, an outlet) go with the wall, or they would float with nothing
 * under them (code review 6 Dec).
 */
export function standsWithoutWall(shape: FloorMapShape, wallIds: Set<string>): boolean {
  if (isOpeningType(shape.type) || ['opening', 'door', 'window'].includes(shape.type)) return false;
  if (shape.parentWallId !== undefined && wallIds.has(shape.parentWallId)) return false;
  if (shape.attachedToWall !== undefined && wallIds.has(shape.attachedToWall)) return false;
  const rel = shape.wallRelative;
  return rel?.wallId !== undefined && wallIds.has(rel.wallId) && (rel.elevationBottom ?? 0) <= FLOOR_TOLERANCE_MM;
}
/** Standing on the floor: a plinth's rounding, not a mount height. */
const FLOOR_TOLERANCE_MM = 10;
/** Resting on what stands under it: the countertop between a base cabinet's top and a sink is about 30 mm. */
const REST_TOLERANCE_MM = 50;

/**
 * Hung on a removed wall but resting on something that stays (a sink or a hob on the base cabinets): it stays with
 * what carries it, as the cabinets do (provlistan 8 dec: removing the kitchen wall took the sink and the hob).
 * Carried means hosted on it, or set on top of it at the same place along the wall.
 */
export function restsOnStanding(shape: FloorMapShape, standing: FloorMapShape[]): boolean {
  const host = shape.metadata?.host as { id?: string; kind?: string } | undefined;
  if (host?.kind === 'object' && standing.some((s) => s.id === host.id)) return true;
  const rel = shape.wallRelative;
  if (!rel) return false;
  const bottom = rel.elevationBottom ?? 0;
  const across = (r: NonNullable<FloorMapShape['wallRelative']>) => [Math.min(r.perpendicularOffset, r.perpendicularOffset + r.depth), Math.max(r.perpendicularOffset, r.perpendicularOffset + r.depth)];
  const [a0, a1] = across(rel);
  return standing.some((s) => {
    const r = s.wallRelative;
    if (!r || r.wallId !== rel.wallId) return false;
    const gap = bottom - ((r.elevationBottom ?? 0) + r.height);
    if (gap < -1 || gap > REST_TOLERANCE_MM) return false;
    const [b0, b1] = across(r);
    return (
      rel.distanceFromWallStart < r.distanceFromWallStart + r.width - 1 &&
      r.distanceFromWallStart < rel.distanceFromWallStart + rel.width - 1 &&
      a0 < b1 - 1 &&
      b0 < a1 - 1
    );
  });
}

export interface ShapeAddParams {
  shape: Omit<FloorMapShape, 'id' | 'planId'> & Partial<Pick<FloorMapShape, 'id' | 'planId'>>;
}

export interface ImageCalibrateParams {
  /** The background image layer being calibrated. */
  id: string;
  /** The two points the person clicked, in world units. */
  from: Point;
  to: Point;
  /** What that distance measures in the real world. */
  realMM: number;
  /**
   * The layer's size as currently DRAWN. Old uploads stored 0/0 and let the
   * renderer substitute the natural size, so the caller resolves it through
   * effectiveImageSize() and passes what is actually on screen — scaling a
   * stored 0 would make the layer vanish.
   */
  effective: { width: number; height: number };
}

export interface PlanScaleGroupParams {
  /** Every shape that belongs to the drawing being rescaled. */
  ids: string[];
  /** The two points the person clicked, in world units. Scaling is about `from`. */
  from: Point;
  to: Point;
  /** What that distance measures in the real world. */
  realMM: number;
}

export interface PlanRescaleParams {
  /** The shapes to scale: everything drawn, or an imported drawing's group. */
  ids: string[];
  /** The point that stays where it is, in world units. */
  about: Point;
  factor: number;
}

export interface OpeningAddParams {
  wallId: string;
  /** Center position along the wall, 0–1. */
  t: number;
  kind: NonNullable<FloorMapShape['openingKind']>;
  widthMM?: number;
  /** Joins the opening to a placed group (a template, an imported plan). */
  groupId?: string;
  /** Tags the opening with the import that created it, so it leaves with it. */
  importId?: string;
  /** A niche's side: the face the user clicked on. */
  nicheSide?: 'front' | 'back';
  /** A door read off a drawing: where it is hinged, and which side of the wall it opens to. */
  swing?: { openingDirection: 'left' | 'right'; swingSide: 'left' | 'right' };
}

export const commands = {
  ...selectionOps,

  'shape.add'(params: ShapeAddParams): FloorMapShape {
    const added: FloorMapShape = {
      ...params.shape,
      id: params.shape.id ?? uuidv4(),
      planId: params.shape.planId ?? planId(),
    } as FloorMapShape;
    // What is added by hand while fasning is on is new, wherever it is added (the wall view placed
    // shelves and cabinets as befintligt, våg 4); what an import reads is what is there.
    const shape = isPhasingOn() && !added.metadata?.importId ? asNew(added) : added;
    commit('Lägg till', [{ op: 'add', shape }]);
    return shape;
  },

  'wall.draw'(params: WallDrawParams): FloorMapShape[] {
    if (!params.points || params.points.length < 2) return [];
    const defaults = getAdminDefaults();
    const created: FloorMapShape[] = [];
    const patches: Patch[] = [];
    // An end that stops at another wall's face is stored on its centre line: that is the T the room graph reads.
    const plan = planId();
    const existing = getShapes().filter((s) => !plan || !s.planId || s.planId === plan);
    const points = params.wallKind === 'boundary' ? params.points : params.points.map((p) => seatOnWallLine(p, existing));
    const existingWalls = params.wallKind === 'boundary' ? [] : existing.filter((s) => s.type === 'wall');
    let onTop = 0;
    // A wall drawn straight on from another, alike in all but length, grows that one instead
    // (Väggmodellen, Carl 27 okt): the existing wall keeps its id, what hangs on it its place.
    const grown = new Map<string, Partial<FloorMapShape>>();
    const now = (s: FloorMapShape) => (grown.has(s.id) ? ({ ...s, ...grown.get(s.id) } as FloorMapShape) : s);
    const growInto = (target: FloorMapShape, wall: FloorMapShape): boolean => {
      if (created.includes(target)) {
        const plan = mergeWalls(target, wall, [], { keepId: target.id });
        if (!plan) return false;
        Object.assign(target, plan.changes[0].updates);
        return true;
      }
      const plan = mergeWalls(now(target), wall, getShapes().map(now), { keepId: target.id });
      if (!plan) return false;
      for (const c of plan.changes) grown.set(c.id, { ...grown.get(c.id), ...c.updates });
      return true;
    };
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      if (Math.hypot(b.x - a.x, b.y - a.y) < JUNCTION_EPSILON) continue;
      // Exactly over a wall that is already there: not a second one in the same place (F422).
      if (wallUnder(a, b, existingWalls, mmToWorld(WALL_WELD_MM))) {
        onTop++;
        continue;
      }
      const wall: FloorMapShape = {
        id: uuidv4(),
        type: 'wall',
        coordinates: { x1: a.x, y1: a.y, x2: b.x, y2: b.y },
        thicknessMM: params.wallKind === 'boundary' ? BOUNDARY_THICKNESS_MM : params.thicknessMM ?? defaults.wallThicknessMM,
        heightMM: params.heightMM ?? defaults.wallHeightMM,
        strokeColor: '#374151',
        planId: planId(),
        metadata: {
          lengthMM: Math.round(worldToMm(Math.hypot(b.x - a.x, b.y - a.y))),
          ...(params.wallKind ? { wallKind: params.wallKind } : {}),
          // A room boundary is no wall: nothing to build or tear out.
          ...(params.wallKind === 'boundary' ? {} : phaseForNew(isPhasingOn())),
        },
      };
      const straightOn = params.wallKind ? null : straightOnFrom(wall, [...created, ...existingWalls.map(now)]);
      if (straightOn && growInto(created.find((c) => c.id === straightOn.id) ?? existingWalls.find((w) => w.id === straightOn.id)!, wall)) continue;
      created.push(wall);
      patches.push({ op: 'add', shape: wall });
    }
    const shapesNow = getShapes();
    for (const [id, updates] of grown) {
      const shape = shapesNow.find((s) => s.id === id);
      if (shape) patches.push(makeUpdatePatch(shape, updates));
    }
    const grownWalls = existingWalls.filter((w) => grown.has(w.id)).map(now);
    if (onTop > 0) toast.info(i18n.t('floormap.wallAlreadyThere', 'Det står redan en vägg där, så ingen ny ritades ovanpå.'));
    commit(params.wallKind === 'boundary' ? 'Dela rum' : 'Rita vägg', patches);
    return [...created, ...grownWalls];
  },

  'shape.move'(params: ShapeMoveParams): void {
    const shapes = getShapes();
    const ids = new Set(params.ids);
    const { dx, dy } = constrainWallDrag(shapes, params.ids, params.dx, params.dy);
    params = { ...params, dx, dy };
    const patches: Patch[] = [];
    // Moved walls drag the ends of the walls they meet, so corners stay shut.
    const walls = stretchMove(shapes, wallsDragged(shapes, params.ids), dx, dy, params.joined ? new Set(params.joined) : undefined);
    for (const shape of shapes) {
      const stretched = walls.get(shape.id);
      if (stretched) {
        patches.push(makeUpdatePatch(shape, { coordinates: stretched }));
        continue;
      }
      if (!ids.has(shape.id)) continue;
      if (shape.type === 'opening' && shape.parentWallId) {
        // When the host wall moves too, the opening rides along with it (the
        // derived-coordinate sync follows the wall) — sliding it as well
        // would move it double.
        if (ids.has(shape.parentWallId)) continue;
        const updates = slideOpening(shape, params.dx, params.dy, shapes);
        if (Object.keys(updates).length > 0) patches.push(makeUpdatePatch(shape, updates));
        continue;
      }
      if (isUnifiedObjectShape(shape)) {
        // Attached object whose host wall moves too: it follows via the
        // object sync pass — translating it as well would double-move it.
        if (shape.wallRelative?.wallId && ids.has(shape.wallRelative.wallId)) continue;
        const { center } = objectPlacement(shape);
        patches.push(
          makeUpdatePatch(shape, {
            // A free translation detaches it from any wall (sync would
            // otherwise yank it straight back).
            wallRelative: undefined,
            coordinates: {
              points: [
                { x: center.x + params.dx, y: center.y + params.dy },
                { x: center.x + params.dx + 1, y: center.y + params.dy + 1 },
              ],
            },
            metadata: {
              ...shape.metadata,
              placementX: center.x + params.dx,
              placementY: center.y + params.dy,
            },
          })
        );
        continue;
      }
      const updates = translateCoordinates(shape, params.dx, params.dy);
      if (Object.keys(updates).length > 0) patches.push(makeUpdatePatch(shape, updates));
    }
    commit('Flytta', patches);
  },

  'opening.add'(params: OpeningAddParams): FloorMapShape | null {
    const wall = getShapes().find((s) => s.id === params.wallId);
    if (!wall) return null;
    const frame = wallFrame(wall);
    if (!frame) return null;
    // A window dropped on a short wall gets the wall's length, not a width that hangs past it.
    const widthMM = Math.round(Math.min(params.widthMM ?? OPENING_DEFAULT_WIDTH_MM[params.kind] ?? 900, worldToMm(frame.length)));
    const t = clampPosition(params.t, mmToWorld(widthMM), frame);
    const shape: FloorMapShape = {
      id: uuidv4(),
      type: 'opening',
      openingKind: params.kind,
      parentWallId: params.wallId,
      positionOnWall: t,
      openingDirection: params.swing?.openingDirection ?? 'left',
      coordinates: { x1: 0, y1: 0, x2: 0, y2: 0 }, // derived at render time from the wall
      planId: planId(),
      ...(params.groupId ? { groupId: params.groupId } : {}),
      metadata: {
        widthMM,
        ...(params.importId ? { importId: params.importId } : {}),
        ...(params.kind === 'niche' ? { nicheSide: params.nicheSide ?? 'front' } : {}),
        ...(params.swing ? { swingSide: params.swing.swingSide } : {}),
        // What a drawing's import reads is what is there; only a door drawn by hand is new.
        ...(params.importId ? {} : phaseForNew(isPhasingOn())),
      },
    };
    commit(params.kind === 'niche' ? 'Placera nisch' : 'Placera öppning', [{ op: 'add', shape }]);
    return shape;
  },

  'object.place'(params: {
    definitionId: string;
    center: Point;
    rotation?: number;
    wallRelative?: FloorMapShape['wallRelative'] | null;
    /** rooms-table id when placed inside a linked room (E3 mirroring). */
    roomId?: string | null;
    /** Set on the new object in the same step: a form the search asked for ("halvpelare"). */
    metadata?: Record<string, unknown>;
  }): FloorMapShape | null {
    const def = getUnifiedObjectById(params.definitionId);
    if (!def) return null;
    const shapes = getShapes();
    const maxZ = Math.max(0, ...shapes.filter((s) => s.type !== 'room').map((s) => s.zIndex ?? 0), 99);
    const shape = buildObjectShape(
      def,
      params.center,
      params.rotation ?? 0,
      planId(),
      params.wallRelative ?? null,
      maxZ + 1
    );
    if (params.roomId) shape.roomId = params.roomId;
    if (params.metadata) shape.metadata = { ...shape.metadata, ...params.metadata };
    if (isPhasingOn()) shape.metadata = { ...shape.metadata, ...phaseForNew(true) };
    commit('Placera objekt', [{ op: 'add', shape }]);
    useFloorMapStore.getState().setSelectedShapeIds([shape.id]);
    return shape;
  },

  /** Absolute move for a single object — used by the drag interaction so
   * wall capture/slide/release lands exactly where the snap computed. */
  'object.moveTo'(params: {
    id: string;
    center: Point;
    rotation: number;
    wallRelative?: FloorMapShape['wallRelative'] | null;
  }): void {
    const shape = getShapes().find((s) => s.id === params.id);
    if (!shape || !isUnifiedObjectShape(shape)) return;
    commit('Flytta objekt', [
      makeUpdatePatch(shape, {
        rotation: params.rotation,
        wallRelative: params.wallRelative ?? undefined,
        coordinates: {
          points: [
            { x: params.center.x, y: params.center.y },
            { x: params.center.x + 1, y: params.center.y + 1 },
          ],
        },
        metadata: {
          ...shape.metadata,
          placementX: params.center.x,
          placementY: params.center.y,
          rotation: params.rotation,
        },
      }),
    ]);
  },

  /** Rotate a single object in place around its own center. */
  'object.rotate'(params: { id: string; degrees: number }): void {
    const shape = getShapes().find((s) => s.id === params.id);
    if (!shape || !isUnifiedObjectShape(shape)) return;
    const def = getObjectDef(shape);
    if (def && !def.wallBehavior.canRotate) return;
    commit('Rotera objekt', [turnedObjectPatch(shape, params.degrees)]);
  },

  'opening.setWidth'(params: { id: string; widthMM: number }): void {
    const shapes = getShapes();
    const shape = shapes.find((s) => s.id === params.id);
    if (!shape || shape.type !== 'opening' || !shape.parentWallId) return;
    const wall = shapes.find((s) => s.id === shape.parentWallId);
    const frame = wall ? wallFrame(wall) : null;
    if (!frame) return;
    const widthMM = Math.round(Math.max(300, Math.min(params.widthMM, openingMaxWidthMM(shape, shapes) ?? params.widthMM)));
    // Re-clamp the position so the resized opening still fits on the wall.
    const t = clampPosition(shape.positionOnWall ?? 0.5, mmToWorld(widthMM), frame);
    commit('Ändra öppningsbredd', [
      makeUpdatePatch(shape, {
        metadata: { ...shape.metadata, widthMM },
        positionOnWall: t,
      }),
    ]);
  },

  /**
   * Height and sill of an opening (mm). The opening stays inside the wall:
   * the sill never below the floor, the top never above the wall's top over it.
   * A top at the wall's top is "Till taket" (dom 3 dec): stored as a relation that follows the wall, and a height
   * below it lets go of the relation, so the lintel comes back.
   */
  'opening.setHeight'(params: { id: string; heightMM?: number; sillMM?: number; toCeiling?: boolean }): void {
    const shapes = getShapes();
    const shape = shapes.find((s) => s.id === params.id);
    if (!shape || shape.type !== 'opening') return;
    const wall = shapes.find((s) => s.id === shape.parentWallId);
    const ceilingMM = wall ? openingCeilingMM(shape, wall) : 2400;
    const now = openingHeights(shape);
    const sillMM = hasSill(shape.openingKind) ? Math.round(Math.max(0, Math.min(params.sillMM ?? now.sillMM, ceilingMM - 200))) : 0;
    const room = ceilingMM - sillMM;
    const wasToCeiling = goesToCeiling(shape);
    const asked = params.toCeiling ?? (params.heightMM !== undefined ? params.heightMM >= room : wasToCeiling);
    const heightMM = asked ? room : Math.round(Math.max(200, Math.min(params.heightMM ?? now.heightMM, room)));
    const toCeiling = asked || heightMM >= room;
    if (heightMM === now.heightMM && sillMM === now.sillMM && toCeiling === wasToCeiling && shape.metadata?.heightMM !== undefined) return;
    commit(toCeiling && !wasToCeiling ? 'Öppning till taket' : 'Ändra öppningshöjd', [
      makeUpdatePatch(shape, {
        metadata: {
          ...shape.metadata,
          heightMM,
          toCeiling: toCeiling || undefined,
          ...(hasSill(shape.openingKind) ? { sillHeightMM: sillMM } : {}),
        },
      }),
    ]);
  },

  /** A niche's depth into the wall and the face it opens on. */
  'opening.setNiche'(params: { id: string; depthMM?: number; side?: 'front' | 'back' }): void {
    const shapes = getShapes();
    const shape = shapes.find((s) => s.id === params.id);
    if (!shape || shape.type !== 'opening' || shape.openingKind !== 'niche') return;
    const wall = shapes.find((s) => s.id === shape.parentWallId);
    const maxDepth = Math.max(10, (wall?.thicknessMM ?? 120) - 20);
    const depthMM = params.depthMM !== undefined ? Math.round(Math.max(10, Math.min(params.depthMM, maxDepth))) : shape.metadata?.depthMM;
    const nicheSide = params.side ?? shape.metadata?.nicheSide ?? 'front';
    if (depthMM === shape.metadata?.depthMM && nicheSide === shape.metadata?.nicheSide) return;
    commit('Ändra nisch', [makeUpdatePatch(shape, { metadata: { ...shape.metadata, depthMM, nicheSide } })]);
  },

  /** Door ↔ window ↔ balcony door…: the import cannot tell a balcony door from a window in plan. */
  'opening.setKind'(params: { id: string; kind: NonNullable<FloorMapShape['openingKind']> }): void {
    const shape = getShapes().find((s) => s.id === params.id);
    if (!shape || shape.type !== 'opening' || shape.openingKind === params.kind) return;
    commit('Byt öppningstyp', [makeUpdatePatch(shape, { openingKind: params.kind })]);
  },

  'opening.flip'(params: { id: string }): void {
    const shape = getShapes().find((s) => s.id === params.id);
    if (!shape || shape.type !== 'opening') return;
    commit('Vänd öppning', [
      makeUpdatePatch(shape, {
        openingDirection: shape.openingDirection === 'right' ? 'left' : 'right',
        // A door swinging as drawn mirrors whole, hinge and side together, as a planner door always has.
        ...(shape.metadata?.swingSide
          ? { metadata: { ...shape.metadata, swingSide: shape.metadata.swingSide === 'left' ? 'right' : 'left' } }
          : {}),
      }),
    ]);
  },

  /**
   * Gångjärn Vänster/Höger: the hinge moves to the other jamb and the door still opens to the same side of the wall.
   * Vänd (F) mirrors the whole door; the two together reach all four doors (nattvandraren 18 dec: both did the same).
   */
  'opening.setHinge'(params: { id: string; side: 'left' | 'right' }): void {
    const shape = getShapes().find((s) => s.id === params.id);
    if (!shape || shape.type !== 'opening' || (shape.openingDirection ?? 'left') === params.side) return;
    const opensTo = (shape.metadata?.swingSide as 'left' | 'right' | undefined) ?? (shape.openingDirection === 'right' ? 'right' : 'left');
    commit('Byt gångjärnssida', [makeUpdatePatch(shape, { openingDirection: params.side, metadata: { ...shape.metadata, swingSide: opensTo } })]);
  },

  'junction.move'(params: JunctionMoveParams): void {
    const shapes = getShapes();
    const patches: Patch[] = [];
    const moved = new Set<string>();
    const stems: { id: string; end: 'start' | 'end'; a: { x: number; y: number }; b: { x: number; y: number } }[] = [];
    for (const shape of shapes) {
      if (!isWall(shape)) continue;
      const c = shape.coordinates as LineCoordinates;
      // Ends drawn as one corner move as one (and an import's near-miss heals on the first drag).
      const weld = mmToWorld(WALL_WELD_MM);
      const touchesStart = Math.hypot(c.x1 - params.at.x, c.y1 - params.at.y) < weld;
      const touchesEnd = Math.hypot(c.x2 - params.at.x, c.y2 - params.at.y) < weld;
      if (!touchesStart && !touchesEnd) continue;
      moved.add(shape.id);
      const a = touchesStart ? params.to : { x: c.x1, y: c.y1 };
      const b = touchesEnd ? params.to : { x: c.x2, y: c.y2 };
      for (const stem of teeStemsOn(shapes, { x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 }, new Set([shape.id]))) {
        stems.push({ ...stem, a, b });
      }
      patches.push(
        makeUpdatePatch(shape, {
          coordinates: {
            x1: touchesStart ? params.to.x : c.x1,
            y1: touchesStart ? params.to.y : c.y1,
            x2: touchesEnd ? params.to.x : c.x2,
            y2: touchesEnd ? params.to.y : c.y2,
          },
        })
      );
    }
    // Walls standing on a turned or stretched wall as a T stay on it.
    for (const stem of stems) {
      if (moved.has(stem.id)) continue;
      moved.add(stem.id);
      const shape = shapes.find((s) => s.id === stem.id)!;
      const c = shape.coordinates as LineCoordinates;
      const q = projectOnLine(stem.end === 'start' ? { x: c.x1, y: c.y1 } : { x: c.x2, y: c.y2 }, stem.a, stem.b);
      patches.push(
        makeUpdatePatch(shape, {
          coordinates: stem.end === 'start' ? { ...c, x1: q.x, y1: q.y } : { ...c, x2: q.x, y2: q.y },
        })
      );
    }
    commit('Flytta hörn', patches);
  },

  'shape.delete'(params: ShapeDeleteParams): void {
    const shapes = getShapes();
    const ids = new Set(params.ids);
    const targeted = shapes.filter((s) => ids.has(s.id) && !s.locked);
    // Room-linked shapes: don't silently orphan the room entity. Defer to the
    // shared 3-choice dialog (drawing + room / drawing only / cancel) unless the
    // dialog has already resolved (confirmed).
    if (!params.confirmed) {
      const roomShapes = targeted.filter((s) => s.type === 'room' && s.roomId);
      if (roomShapes.length > 0) {
        useFloorMapStore.getState().setPendingRoomShapeDeletion({
          shapeIds: params.ids,
          rooms: roomShapes.map((s) => ({ shapeId: s.id, roomId: s.roomId as string })),
          via: 'v2',
        });
        return;
      }
    }
    // A deleted room takes the walls that are only its own; a wall another
    // room also lies against stays (Cowork CW-F12: Delete left an empty box).
    const ownWalls = wallsOnlyBounding(targeted.filter((s) => s.type === 'room'), shapes, ids);
    targeted.push(...ownWalls.filter((w) => !ids.has(w.id) && !w.locked));
    // What hangs on a deleted wall goes with it, in the same undo step: an
    // opening or a wall-mounted object without its wall is invisible but would
    // still be saved and counted.
    const removedWallIds = new Set(targeted.filter((s) => s.type === 'wall').map((s) => s.id));
    const hung = removedWallIds.size === 0 ? [] : shapes.filter((s) => !ids.has(s.id) && isHungOnWall(s, removedWallIds));
    // Cabinets and furniture stand on the floor: they stay where they are, let go of the wall
    // (UX-rond 4 Dec: removing a wall took the whole kitchen row with it).
    const onFloor = hung.filter((s) => standsWithoutWall(s, removedWallIds));
    // A sink or a hob on those cabinets stays with them.
    const standing = [...onFloor, ...hung.filter((s) => !onFloor.includes(s) && !isOpeningType(s.type) && restsOnStanding(s, onFloor))];
    const onWalls = hung.filter((s) => !standing.includes(s));
    // The oven goes with its housing, the lamps with the mirror.
    const going = withHostedDescendants([...targeted, ...onWalls].map((s) => s.id), shapes);
    const dependents = shapes.filter((s) => going.has(s.id) && !targeted.includes(s));
    const patches: Patch[] = [...targeted, ...dependents].map((s) => ({ op: 'remove' as const, shape: s }));
    // Letting go of the wall keeps its own height and height above the floor, which wallRelative carried.
    patches.push(
      ...standing
        .filter((s) => !going.has(s.id))
        .map((s) =>
          makeUpdatePatch(s, {
            wallRelative: undefined,
            metadata: { ...s.metadata, elevationHeight: s.wallRelative!.height, elevationBottom: s.wallRelative!.elevationBottom ?? 0 },
          }),
        ),
    );
    commit('Ta bort', patches);
    useFloorMapStore.getState().clearSelection();
  },

  /**
   * Slå ihop väggarna: two walls on one line become the longer one, grown over both;
   * what hung on the other moves onto it (geometry/wallMerge). One Ångra step.
   */
  'wall.merge'(params: { ids: [string, string]; thicknessMM?: number; heightMM?: number; asideMm?: number; label?: string }): string | null {
    const shapes = getShapes();
    const a = shapes.find((s) => s.id === params.ids[0]);
    const b = shapes.find((s) => s.id === params.ids[1]);
    if (!a || !b || a.locked || b.locked) return null;
    const plan = mergeWalls(a, b, shapes, params);
    if (!plan) return null;
    const drop = shapes.find((s) => s.id === plan.dropId)!;
    const patches: Patch[] = plan.changes.flatMap((c) => {
      const shape = shapes.find((s) => s.id === c.id);
      return shape ? [makeUpdatePatch(shape, c.updates)] : [];
    });
    patches.push({ op: 'remove', shape: drop });
    // A merge moves nothing in the room: a corner at the joint must not ride out to the far end (Cowork F601).
    withRoomsStaying(() => commit(params.label ?? i18n.t('floormap.mergeWalls.step', 'Slå ihop väggar'), patches));
    return plan.keepId;
  },

  'shape.update'(params: ShapeUpdateParams): void {
    const shape = getShapes().find((s) => s.id === params.id);
    if (!shape) return;
    commit('Ändra', [makeUpdatePatch(shape, params.updates)]);
  },

  /** Several shapes changed as one step: one Cmd+Z takes them all back. */
  /**
   * What a worktop is, written to every cabinet of it as one undo step (it is counted from them): material, colour,
   * the overhangs that make its Bredd and Djup (elevation/worktopMeasures.ts).
   */
  'worktop.setSpec'(params: { ids: string[]; spec: Partial<WorktopSpec>; label?: string }): void {
    const ids = new Set(params.ids);
    const patches = getShapes()
      .filter((s) => ids.has(s.id))
      .map((s) => {
        const now = (s.metadata?.worktop ?? {}) as WorktopSpec;
        return makeUpdatePatch(s, { metadata: { ...s.metadata, worktop: { ...now, ...params.spec } } });
      });
    if (patches.length) commit(params.label ?? 'Ändra bänkskiva', patches);
  },

  /**
   * "Dela här" on a worktop (Carl 11 dec): in each row it goes through (an island has two), a joint after one cabinet,
   * stored on that cabinet alone, and no end overhang at the joint on either side. One undo step.
   */
  'worktop.split'(params: { cuts: { afterId: string; leftIds: string[]; rightIds: string[] }[]; label?: string }): void {
    const left = new Set(params.cuts.flatMap((c) => c.leftIds));
    const right = new Set(params.cuts.flatMap((c) => c.rightIds));
    const joint = new Set(params.cuts.map((c) => c.afterId));
    const patches = getShapes()
      .filter((s) => left.has(s.id) || right.has(s.id))
      .map((s) => {
        const now = (s.metadata?.worktop ?? {}) as WorktopSpec;
        const worktop = left.has(s.id) ? { ...now, overhangRightMM: 0 } : { ...now, overhangLeftMM: 0 };
        return makeUpdatePatch(s, { metadata: { ...s.metadata, worktop, ...(joint.has(s.id) ? { worktopJoint: true } : {}) } });
      });
    if (patches.length) commit(params.label ?? 'Dela bänkskivan', patches);
  },

  /** "Slå ihop" at a worktop joint: per row, the joint gone and one description on every cabinet of it. One undo step. */
  'worktop.join'(params: { parts: { afterId: string; ids: string[]; spec: WorktopSpec }[]; label?: string }): void {
    const specOf = new Map(params.parts.flatMap((p) => p.ids.map((id) => [id, p.spec] as const)));
    // Only the joint being joined goes: a cabinet further along the right piece may carry the next joint (A | B | C).
    const joints = new Set(params.parts.map((p) => p.afterId));
    const patches = getShapes()
      .filter((s) => specOf.has(s.id))
      .map((s) => {
        const { worktopJoint: _joint, ...rest } = s.metadata ?? {};
        const metadata = joints.has(s.id) ? rest : s.metadata ?? {};
        return makeUpdatePatch(s, { metadata: { ...metadata, worktop: specOf.get(s.id) } });
      });
    if (patches.length) commit(params.label ?? 'Slå ihop bänkskivan', patches);
  },

  /**
   * "Dela här" on a board, a rod, a bench (Carl 11 dec): the thing becomes the left piece and a new thing the right
   * one, as one undo step. Returns the new piece's id, or null when the cut does not fit.
   */
  'object.split'(params: { id: string; fromLeftMM: number; label?: string }): string | null {
    const shapes = getShapes();
    const shape = shapes.find((s) => s.id === params.id);
    if (!shape) return null;
    const cut = splitObjectAt(shape, shapes, params.fromLeftMM);
    if (!cut) return null;
    const piece = { ...cut.piece, id: uuidv4() } as FloorMapShape;
    commit(params.label ?? 'Dela', [makeUpdatePatch(shape, cut.keep), { op: 'add', shape: piece }]);
    return piece.id;
  },

  'shapes.update'(params: { label: string; changes: ShapeUpdateParams[] }): void {
    const shapes = getShapes();
    const patches = params.changes.flatMap((c) => {
      const shape = shapes.find((s) => s.id === c.id);
      return shape ? [makeUpdatePatch(shape, c.updates)] : [];
    });
    if (patches.length) commit(params.label, patches);
  },

  /**
   * Give a background image a REAL scale.
   *
   * Until this runs, a traced layer has no relationship to millimetres at all:
   * the import sizes a drawing to an assumed 10 m span and a manual upload uses
   * the image's pixel dimensions. Everything drawn on top therefore looks
   * plausible and measures wrong.
   *
   * The person clicks along something whose true length they know — a wall, a
   * door, a scale bar — and types that length. The layer is scaled about the
   * FIRST clicked point, so the thing they just pointed at stays where it is
   * and the plan grows or shrinks around it.
   *
   * Returns the factor applied, so the caller can tell them what happened.
   */
  'image.calibrate'(params: ImageCalibrateParams): number | null {
    const shape = getShapes().find((s) => s.id === params.id && s.type === 'image');
    if (!shape) return null;

    const measured = Math.hypot(params.to.x - params.from.x, params.to.y - params.from.y);
    // A stray double-click gives a near-zero segment; scaling by it would send
    // the factor to infinity. Ask for a real drag instead of guessing.
    if (measured < CALIBRATE_MIN_SPAN) return null;
    if (!Number.isFinite(params.realMM) || params.realMM < CALIBRATE_MIN_MM) return null;
    if (params.realMM > CALIBRATE_MAX_MM) return null;

    const factor = mmToWorld(params.realMM) / measured;
    if (!Number.isFinite(factor) || factor <= 0) return null;

    const c = shape.coordinates as ImageCoordinates;
    const { width, height } = params.effective;
    if (!width || !height) return null;

    const a = params.from;
    commit('Kalibrera skala', [
      makeUpdatePatch(shape, {
        coordinates: {
          ...c,
          x: a.x + (c.x - a.x) * factor,
          y: a.y + (c.y - a.y) * factor,
          width: width * factor,
          height: height * factor,
        },
        // Recorded, so tracing knows the scale is real rather than inferring
        // it from a start width that proves nothing.
        metadata: { ...shape.metadata, scaleCalibrated: true },
      }),
    ]);
    return factor;
  },

  /**
   * "Ange ett mått": rescale a whole drawn or imported plan from ONE known length.
   *
   * A phone photo of a hand sketch or a Hemnet screenshot has no scale at all,
   * so whatever was traced from it is the right shape at a wrong size. The
   * person clicks two points whose true distance they know and types it;
   * every given shape is scaled about `from` by realMM / measured, in one
   * undo step.
   *
   * Real-mm properties (wall thickness and height, opening and object sizes)
   * are physical sizes and stay. Openings carry no world geometry — they ride
   * their wall through the executor's opening sync, as do wall-attached
   * objects. Room areas scale by the factor squared; the room reconciler
   * then refreshes any room that is bound to walls.
   *
   * Returns the factor applied, or null when the input cannot give one.
   */
  'plan.scaleGroup'(params: PlanScaleGroupParams): number | null {
    const measured = Math.hypot(params.to.x - params.from.x, params.to.y - params.from.y);
    if (measured < CALIBRATE_MIN_SPAN) return null;
    if (!Number.isFinite(params.realMM) || params.realMM < CALIBRATE_MIN_MM) return null;
    if (params.realMM > CALIBRATE_MAX_MM) return null;
    const factor = mmToWorld(params.realMM) / measured;
    if (!Number.isFinite(factor) || factor <= 0) return null;

    const patches = rescalePatches(getShapes(), new Set(params.ids), params.from, factor);
    if (patches.length === 0) return null;
    commit('Skala om ritningen', patches);
    return factor;
  },

  /**
   * "Planen är ritad i fel skala": scale what is drawn about one point by one
   * factor, the picture under it left as it is, in one undo step
   * (kalibrera-om-hela-planen). Returns the factor applied, or null.
   */
  'plan.rescale'(params: PlanRescaleParams): number | null {
    const { factor } = params;
    if (!Number.isFinite(factor) || factor < RESCALE_MIN || factor > RESCALE_MAX || Math.abs(factor - 1) < 1e-6) return null;
    const patches = rescalePatches(getShapes(), new Set(params.ids), params.about, factor);
    if (patches.length === 0) return null;
    commit('Skala om allt ritat', patches);
    return factor;
  },

  /**
   * Set wall thickness (mm) on one or more walls — one undo step.
   * Exterior walls are ~300–400 mm, interior ~70–120 mm. Non-walls in the
   * id list are ignored. Clamped to a sane 20–1000 mm range.
   */
  'wall.setThickness'(params: { ids: string[]; thicknessMM: number }): void {
    const ids = new Set(params.ids);
    const thicknessMM = Math.round(Math.max(20, Math.min(params.thicknessMM, 1000)));
    // A wall with a room on one side keeps that side still: it moves out by half the change, and the
    // walls it meets stretch along. Applied wall by wall on a working copy so moves add up.
    let work = getShapes();
    const original = new Map(work.map((s) => [s.id, s]));
    for (const wall of work.filter((s) => ids.has(s.id) && isWall(s) && s.thicknessMM !== thicknessMM)) {
      const current = work.find((s) => s.id === wall.id)!;
      const shift = thicknessShift(current, work, thicknessMM);
      const moved = shift ? stretchMove(work, new Set([wall.id]), shift.dx, shift.dy) : new Map<string, LineCoordinates>();
      work = work.map((s) => (s.id === wall.id ? { ...s, thicknessMM, ...(moved.has(s.id) ? { coordinates: moved.get(s.id)! } : {}) } : moved.has(s.id) ? { ...s, coordinates: moved.get(s.id)! } : s));
    }
    const patches: Patch[] = work
      .filter((s) => original.get(s.id) !== s)
      .map((s) => {
        const was = original.get(s.id)!;
        return makeUpdatePatch(was, {
          ...(s.thicknessMM !== was.thicknessMM ? { thicknessMM: s.thicknessMM } : {}),
          ...(s.coordinates !== was.coordinates ? { coordinates: s.coordinates } : {}),
        });
      });
    if (patches.length) commit('Ändra väggtjocklek', patches);
  },

  /**
   * Set wall height (mm) on one or more walls — one undo step. Drives the
   * elevation/wall view. Clamped to 100–6000 mm (a low half wall or a kerb is still a wall).
   */
  'wall.setHeight'(params: { ids: string[]; heightMM: number }): void {
    const ids = new Set(params.ids);
    const heightMM = Math.round(Math.max(100, Math.min(params.heightMM, 6000)));
    const patches: Patch[] = getShapes()
      .filter((s) => ids.has(s.id) && isWall(s) && s.heightMM !== heightMM)
      .map((s) => {
        if (!s.wallTop) return makeUpdatePatch(s, { heightMM });
        // A shaped top moves as one: the highest point goes to the new height, the slope and the corners keep.
        const top = wallTopOf(s);
        const d = heightMM - Math.max(top.start, top.end);
        return makeUpdatePatch(s, wallTopFields({ ...top, start: Math.max(100, top.start + d), end: Math.max(100, top.end + d) }));
      });
    if (patches.length) commit('Ändra vägghöjd', patches);
  },

  /**
   * Shape a wall's top (omdömesmodellen 3 dec): the height at either end (a slope) and the radius of either top
   * corner. Heights are kept 100–6000 mm; a straight result stores no top at all. One undo step.
   */
  'wall.setTop'(params: { id: string; top: Partial<WallTop>; label?: string }): void {
    const wall = getShapes().find((s) => s.id === params.id && isWall(s));
    if (!wall) return;
    const now = wallTopOf(wall);
    const clampH = (v: number) => Math.max(100, Math.min(6000, v));
    const next: WallTop = {
      start: clampH(params.top.start ?? now.start),
      end: clampH(params.top.end ?? now.end),
      startRadius: Math.max(0, params.top.startRadius ?? now.startRadius),
      endRadius: Math.max(0, params.top.endRadius ?? now.endRadius),
    };
    const fields = wallTopFields(next);
    if (fields.heightMM === wall.heightMM && JSON.stringify(fields.wallTop) === JSON.stringify(wall.wallTop)) return;
    commit(params.label ?? 'Ändra väggens överkant', [makeUpdatePatch(wall, fields)]);
  },

  /**
   * Set font size and/or bold/italic on a text shape. Any subset may be given;
   * bold/italic merge into the existing textStyle.
   */
  'text.setStyle'(params: { id: string; fontSize?: number; isBold?: boolean; isItalic?: boolean }): void {
    const shape = getShapes().find((s) => s.id === params.id);
    if (!shape || (shape.type !== 'text' && shape.type !== 'sticky_note')) return;
    const updates: Partial<FloorMapShape> = {};
    if (params.fontSize !== undefined) updates.fontSize = Math.max(8, Math.min(200, Math.round(params.fontSize)));
    if (params.isBold !== undefined || params.isItalic !== undefined) {
      updates.textStyle = {
        isBold: params.isBold ?? shape.textStyle?.isBold ?? false,
        isItalic: params.isItalic ?? shape.textStyle?.isItalic ?? false,
      };
    }
    if (Object.keys(updates).length > 0) commit('Ändra text', [makeUpdatePatch(shape, updates)]);
  },

  /**
   * Set the opacity of a background/trace image (0.05–1). Used while tracing so
   * the drawing stays visible over the underlay.
   */
  'image.setOpacity'(params: { id: string; opacity: number }): void {
    const shape = getShapes().find((s) => s.id === params.id);
    if (!shape || shape.type !== 'image') return;
    const opacity = Math.max(0.05, Math.min(1, params.opacity));
    if (shape.imageOpacity === opacity) return;
    commit('Ändra bildopacitet', [makeUpdatePatch(shape, { imageOpacity: opacity })]);
  },

  /**
   * Scale a background/trace image so its width matches a real-world measure
   * (mm), keeping aspect ratio — the calibrate step of tracing. Requires the
   * image to have a materialized width (all new uploads do).
   */
  'image.setWidth'(params: { id: string; widthMM: number }): void {
    const shape = getShapes().find((s) => s.id === params.id);
    if (!shape || shape.type !== 'image') return;
    const c = shape.coordinates as { x: number; y: number; width: number; height: number };
    if (!c.width || c.width < 1) return; // not materialized — can't scale reliably
    const targetWidth = mmToWorld(Math.max(100, params.widthMM));
    const factor = targetWidth / c.width;
    commit('Skala bild', [
      makeUpdatePatch(shape, {
        coordinates: { ...c, width: targetWidth, height: c.height * factor },
        metadata: { ...shape.metadata, scaleCalibrated: true },
      }),
    ]);
  },

  /**
   * A typed length that keeps the room: the wall at the far end is pushed, not one corner.
   * With a face, the length is that face's (the room's inside on the room's side, the outside
   * outside): the centre line becomes what makes that face the typed length.
   */
  'wall.typeLength'(params: { id: string; lengthMM: number; face?: 'front' | 'back' }): void {
    if (!checkLengthMm(params.lengthMM)) return;
    const shapes = getShapes();
    const centreMM = params.face ? faceToCentreMm(shapes, params.id, params.face, params.lengthMM) : params.lengthMM;
    if (centreMM === null || !checkLengthMm(centreMM)) return;
    const moves = setWallLength(shapes, params.id, centreMM);
    if (!moves) return;
    const patches: Patch[] = [];
    for (const shape of shapes) {
      const c = moves.get(shape.id);
      if (!c) continue;
      patches.push(
        makeUpdatePatch(shape, {
          coordinates: c,
          ...(shape.id === params.id ? { metadata: { ...shape.metadata, lengthMM: Math.round(centreMM) } } : {}),
        })
      );
    }
    commit('Sätt vägglängd', patches);
  },

  'wall.setLength'(params: WallSetLengthParams): void {
    if (!checkLengthMm(params.lengthMM)) return;
    const shape = getShapes().find((s) => s.id === params.id);
    if (!shape || !isWall(shape)) return;
    const c = shape.coordinates as LineCoordinates;
    const length = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    if (length === 0) return;
    const targetWorld = mmToWorld(params.lengthMM);
    const ux = (c.x2 - c.x1) / length;
    const uy = (c.y2 - c.y1) / length;
    const coordinates: LineCoordinates =
      params.anchor === 'end'
        ? { x1: c.x2 - ux * targetWorld, y1: c.y2 - uy * targetWorld, x2: c.x2, y2: c.y2 }
        : { x1: c.x1, y1: c.y1, x2: c.x1 + ux * targetWorld, y2: c.y1 + uy * targetWorld };
    commit('Sätt vägglängd', [
      makeUpdatePatch(shape, {
        coordinates,
        metadata: { ...shape.metadata, lengthMM: Math.round(params.lengthMM) },
      }),
    ]);
  },
};

export type CommandName = keyof typeof commands;
export type CommandParams<N extends CommandName> = Parameters<(typeof commands)[N]>[0];
export type CommandResult<N extends CommandName> = ReturnType<(typeof commands)[N]>;

/** Execute a named command. The single entry point for UI tools and Renaida. */
export function execute<N extends CommandName>(name: N, params: CommandParams<N>): CommandResult<N> {
  const handler = commands[name] as (p: CommandParams<N>) => CommandResult<N>;
  return handler(params);
}

export { transaction };
