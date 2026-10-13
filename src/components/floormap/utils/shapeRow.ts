/**
 * A shape as its floor_map_shapes row. Pure: shared by the save, the
 * keepalive flush and the save baseline (planBaseline), so all three agree on
 * what "changed" means.
 */
import type { FloorMapShape } from '../types';

export const shapeToRow = (shape: FloorMapShape, planId: string, projectId: string) => ({
  id: shape.id,
  project_id: projectId, // CRITICAL: Required for RLS
  plan_id: planId,
  shape_type: shape.type,
  color: shape.color || null,
  stroke_color: shape.strokeColor || null,
  shape_data: {
    coordinates: shape.coordinates,
    points: shape.coordinates, // Legacy compatibility
    strokeColor: shape.strokeColor,
    // Read back by the loader; not part of the FloorMapShape type.
    fillColor: (shape as FloorMapShape & { fillColor?: string }).fillColor,
    text: shape.text,
    thicknessMM: shape.thicknessMM,
    heightMM: shape.heightMM,
    name: shape.name,
    notes: shape.notes,
    symbolType: shape.symbolType,
    metadata: shape.metadata,
    // Image-specific properties
    imageUrl: shape.imageUrl,
    imageOpacity: shape.imageOpacity,
    locked: shape.locked,
    zIndex: shape.zIndex,
    // View mode property
    shapeViewMode: shape.shapeViewMode,
    // Parent wall reference for elevation shapes
    parentWallId: shape.parentWallId,
    // Material properties
    material: shape.material,
    materialSpec: shape.materialSpec,
    treatment: shape.treatment,
    treatmentColor: shape.treatmentColor,
    manufacturer: shape.manufacturer,
    productCode: shape.productCode,
    // Wall-relative positioning (for elevation objects like outlets, switches)
    wallRelative: shape.wallRelative,
    // Rotation + object/opening fields (dropped before 2026-07 — losing
    // rotation made wall-snapped objects "lie down" after a reload)
    rotation: shape.rotation,
    objectCategory: shape.objectCategory,
    openingKind: shape.openingKind,
    positionOnWall: shape.positionOnWall,
    openingDirection: shape.openingDirection,
    area: shape.area,
    // Room finishes (skiva E): rooms without a rooms row keep their
    // floor material and wall colour only here.
    surfaceTint: shape.surfaceTint,
    surfaceLabel: shape.surfaceLabel,
    surfacePattern: shape.surfacePattern,
    wallSurfaceColor: shape.wallSurfaceColor,
    wallPaint: shape.wallPaint,
    floorState: shape.floorState,
    floorHeating: shape.floorHeating,
    floorZones: shape.floorZones,
    floorLayout: shape.floorLayout,
    floorPaint: shape.floorPaint,
    // Väggdetaljer: paint + lower band per face (was never saved before 2026-10-11)
    sides: shape.sides,
  },
  room_id: shape.roomId || null,
});