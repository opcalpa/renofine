/**
 * v2 model helpers for library objects (toilets, sofas, radiators, …).
 *
 * Storage stays in the legacy form so both editors and the elevation view
 * keep working against the same rows: type:'freehand' + metadata
 * {isUnifiedObject, unifiedObjectId, placementX/Y (world center), scale} +
 * shape.rotation (degrees) + wallRelative (mm) when wall-attached.
 * placementX/Y is kept authoritative for rendering/bounds in v2; an executor
 * sync pass re-derives it from wallRelative whenever the host wall moves.
 */

import { v4 as uuidv4 } from 'uuid';
import { FloorMapShape } from '../../types';
import {
  UnifiedObjectDefinition,
  getUnifiedObjectById,
} from '../../objectLibrary';
import { CUSTOM_BOX, CUSTOM_DRAW_ID } from '../../objectLibrary/definitions/custom';
import { snapObjectToWall } from '../../canvas/utils/viewSync';
import { mmToWorld, worldPerMm, worldToMm } from '../core/units';

export interface Point {
  x: number;
  y: number;
}

export function isUnifiedObjectShape(shape: FloorMapShape): boolean {
  return !!shape.metadata?.isUnifiedObject && typeof shape.metadata?.unifiedObjectId === 'string';
}

/** The catalog entry a stored object points at, without instance overrides. */
function catalogDef(shape: FloorMapShape): UnifiedObjectDefinition | null {
  if (!isUnifiedObjectShape(shape)) return null;
  const id = shape.metadata!.unifiedObjectId as string;
  // The "draw your own" menu entry is not an object of its own.
  if (id === CUSTOM_DRAW_ID) return CUSTOM_BOX;
  return getUnifiedObjectById(id) ?? null;
}

const positive = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;

/**
 * The definition AS INSTANCED: the catalog entry with this shape's own size
 * (customWidthMM/customDepthMM, elevationHeight) and floor elevation folded
 * in. Everything that sizes an object from its definition — the wall snap
 * while dragging above all — then uses the instance's real measurements
 * instead of resetting a 2400 mm bench to the catalog's 600 mm.
 */
export function getObjectDef(shape: FloorMapShape): UnifiedObjectDefinition | null {
  const def = catalogDef(shape);
  if (!def) return null;
  const meta = shape.metadata ?? {};
  const width = positive(meta.customWidthMM) ?? def.dimensions.width;
  const depth = positive(meta.customDepthMM) ?? def.dimensions.depth;
  const height = positive(meta.elevationHeight) ?? def.dimensions.height;
  const bottom =
    typeof meta.elevationBottom === 'number' && meta.elevationBottom >= 0
      ? meta.elevationBottom
      : def.wallBehavior.defaultElevationMM;
  if (
    width === def.dimensions.width &&
    depth === def.dimensions.depth &&
    height === def.dimensions.height &&
    bottom === def.wallBehavior.defaultElevationMM
  ) {
    return def;
  }
  return {
    ...def,
    dimensions: { width, depth, height },
    wallBehavior: { ...def.wallBehavior, defaultElevationMM: bottom },
  };
}

/** Object center + rotation in world units, from the authoritative metadata. */
export function objectPlacement(shape: FloorMapShape): { center: Point; rotation: number } {
  return {
    center: {
      x: (shape.metadata?.placementX as number) || 0,
      y: (shape.metadata?.placementY as number) || 0,
    },
    // Fallback to the metadata copy for rows persisted while the top-level
    // rotation field was dropped by the save path (pre-2026-07 bug).
    rotation: shape.rotation ?? (shape.metadata?.rotation as number) ?? 0,
  };
}

/** Instance dimensions in mm — custom objects override the catalog defaults. */
export function objectDimensionsMM(shape: FloorMapShape): { width: number; depth: number } | null {
  const def = getObjectDef(shape);
  if (!def) return null;
  return { width: def.dimensions.width, depth: def.dimensions.depth };
}

/**
 * Height (mm). A wall-hosted object's wallRelative is the elevation view's
 * contract and wins; a free-standing one carries metadata.elevationHeight.
 * objectVerticalUpdates writes both, so they only diverge when another
 * surface (the wall view) edits the wall-hosted copy — which then wins.
 */
export function objectHeightMM(shape: FloorMapShape): number | null {
  const def = getObjectDef(shape);
  if (!def) return null;
  return positive(shape.wallRelative?.height) ?? def.dimensions.height;
}

/** Bottom of the object above the floor (mm), same precedence as the height. */
export function objectElevationMM(shape: FloorMapShape): number | null {
  const def = getObjectDef(shape);
  if (!def) return null;
  const rel = shape.wallRelative?.elevationBottom;
  return typeof rel === 'number' && rel >= 0 ? rel : def.wallBehavior.defaultElevationMM;
}

/** Shape updates for a new height and/or floor elevation — one shape.update. */
export function objectVerticalUpdates(
  shape: FloorMapShape,
  values: { heightMM?: number; elevationMM?: number }
): Partial<FloorMapShape> {
  const metadata = { ...shape.metadata };
  if (values.heightMM !== undefined) metadata.elevationHeight = values.heightMM;
  if (values.elevationMM !== undefined) metadata.elevationBottom = values.elevationMM;
  const updates: Partial<FloorMapShape> = { metadata };
  if (shape.wallRelative) {
    updates.wallRelative = {
      ...shape.wallRelative,
      ...(values.heightMM !== undefined ? { height: values.heightMM } : {}),
      ...(values.elevationMM !== undefined ? { elevationBottom: values.elevationMM } : {}),
    };
  }
  return updates;
}

/**
 * Non-rectangular outline (mm, object-local, centred on the object) for
 * drawn custom objects — an L-shaped sofa, a corner desk. Null = the plain
 * width × depth rectangle.
 */
export function objectFootprintMM(shape: FloorMapShape): Point[] | null {
  const raw = shape.metadata?.footprint;
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const pts: Point[] = [];
  for (const p of raw) {
    const x = (p as Point)?.x;
    const y = (p as Point)?.y;
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
      return null;
    }
    pts.push({ x, y });
  }
  return pts;
}

/** A user-picked colour on the object (hex), or null for the symbol's own. */
export function objectColor(shape: FloorMapShape): string | null {
  return /^#[0-9a-f]{6}$/i.test(shape.color ?? '') ? (shape.color as string) : null;
}

/** Footprint (width × depth) in world units, including the instance scale. */
export function objectFootprintWorld(shape: FloorMapShape): { w: number; d: number } | null {
  const dims = objectDimensionsMM(shape);
  if (!dims) return null;
  const scale = (shape.metadata?.scale as number) || 1;
  return {
    w: mmToWorld(dims.width) * scale,
    d: mmToWorld(dims.depth) * scale,
  };
}

/** Axis-aligned bounds of the (possibly rotated) footprint. */
export function objectBounds(
  shape: FloorMapShape
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const footprint = objectFootprintWorld(shape);
  if (!footprint) return null;
  const { center, rotation } = objectPlacement(shape);
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const halfW = (footprint.w * cos + footprint.d * sin) / 2;
  const halfH = (footprint.w * sin + footprint.d * cos) / 2;
  return {
    minX: center.x - halfW,
    minY: center.y - halfH,
    maxX: center.x + halfW,
    maxY: center.y + halfH,
  };
}

/**
 * Wall snap for a dragged/placed object. Wraps the legacy snapObjectToWall
 * (shared with v1 → identical wallRelative rows) with research-derived
 * thresholds: capture when the object's BACK edge is within `captureWorld`
 * of the wall, measured from the center via depth/2.
 */
export function trySnapObjectToWall(
  def: UnifiedObjectDefinition,
  center: Point,
  shapes: FloorMapShape[],
  planId: string | null,
  captureWorld: number,
  existing?: FloorMapShape['wallRelative']
): { center: Point; rotation: number; wallRelative: NonNullable<FloorMapShape['wallRelative']> } | null {
  if (!def.wallBehavior.attachesToWall) return null;
  const widthWorld = mmToWorld(def.dimensions.width);
  const depthWorld = mmToWorld(def.dimensions.depth);
  const walls = shapes.filter(
    (s) => s.type === 'wall' && (!planId || !s.planId || s.planId === planId)
  );
  if (walls.length === 0) return null;

  const temp: FloorMapShape = {
    id: 'ghost',
    type: 'freehand',
    coordinates: {
      x: center.x - widthWorld / 2,
      y: center.y - depthWorld / 2,
      width: widthWorld,
      height: depthWorld,
    },
    objectCategory: def.category,
    wallRelative: existing,
  } as FloorMapShape;

  const snapped = snapObjectToWall(temp, walls, depthWorld / 2 + captureWorld);
  if (!snapped?.wallRelative) return null;
  const c = snapped.coordinates as { x: number; y: number } | undefined;
  if (!c) return null;
  return {
    center: { x: c.x + widthWorld / 2, y: c.y + depthWorld / 2 },
    rotation: snapped.rotation ?? 0,
    // calculateWallAttachment works in its INPUT units (world px here), but
    // the wallRelative contract — v1's renderer and the elevation view —
    // stores millimeters. Convert the world-derived distances to mm.
    wallRelative: {
      wallId: snapped.wallRelative.wallId,
      distanceFromWallStart: worldToMm(snapped.wallRelative.distanceFromWallStart),
      perpendicularOffset: worldToMm(snapped.wallRelative.perpendicularOffset),
      width: def.dimensions.width,
      depth: def.dimensions.depth,
      height: existing?.height ?? def.dimensions.height,
      elevationBottom: existing?.elevationBottom ?? def.wallBehavior.defaultElevationMM,
    },
  };
}

/** World position + rotation derived from a wallRelative row (v1 formula). */
export function worldFromWallRelative(
  wallRelative: NonNullable<FloorMapShape['wallRelative']>,
  wall: FloorMapShape
): { center: Point; rotation: number } | null {
  const c = wall.coordinates as { x1: number; y1: number; x2: number; y2: number };
  if (typeof c?.x1 !== 'number') return null;
  const dx = c.x2 - c.x1;
  const dy = c.y2 - c.y1;
  const length = Math.hypot(dx, dy);
  if (length === 0) return null;
  const ux = dx / length;
  const uy = dy / length;
  const pxPerMm = worldPerMm();
  const along = (wallRelative.distanceFromWallStart + wallRelative.width / 2) * pxPerMm;
  const perp = (wallRelative.perpendicularOffset + wallRelative.depth / 2) * pxPerMm;
  return {
    center: {
      x: c.x1 + along * ux + perp * -uy,
      y: c.y1 + along * uy + perp * ux,
    },
    rotation: (Math.atan2(dy, dx) * 180) / Math.PI,
  };
}

/** Build a new object shape in the legacy storage form. */
export function buildObjectShape(
  picked: UnifiedObjectDefinition,
  center: Point,
  rotation: number,
  planId: string | undefined,
  wallRelative: FloorMapShape['wallRelative'] | null,
  zIndex: number
): FloorMapShape {
  // Dropping "Rita eget objekt" without drawing still yields a plain box.
  const def = picked.id === CUSTOM_DRAW_ID ? CUSTOM_BOX : picked;
  return {
    id: uuidv4(),
    type: 'freehand',
    planId,
    coordinates: {
      points: [
        { x: center.x, y: center.y },
        { x: center.x + 1, y: center.y + 1 },
      ],
    },
    strokeColor: '#374151',
    color: 'transparent',
    strokeWidth: 2,
    name: def.name,
    objectCategory: def.category,
    rotation,
    zIndex,
    ...(wallRelative ? { wallRelative } : {}),
    metadata: {
      isUnifiedObject: true,
      unifiedObjectId: def.id,
      placementX: center.x,
      placementY: center.y,
      scale: 1,
      rotation,
      elevationHeight: def.dimensions.height,
      elevationBottom: wallRelative?.elevationBottom ?? def.wallBehavior.defaultElevationMM,
      depth: def.dimensions.depth,
    },
  };
}
