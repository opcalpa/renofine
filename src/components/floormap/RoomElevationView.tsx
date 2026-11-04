/**
 * RoomElevationView - Room-centric elevation view with swipe navigation
 *
 * Shows elevation view of a room's walls with gallery-style navigation.
 * User can swipe between wall segments of any room shape.
 *
 * SEGMENT-BASED APPROACH (v2):
 * - Each room edge is a separate wall segment ("Wall 1", "Wall 2", etc., translated)
 * - Works well for L-shaped and complex rooms
 * - Direction indicates which way you LOOK when viewing the wall
 * - Uses room polygon edges as the baseline dimensions
 * - Overlays actual walls and openings on top
 * - Shows missing walls as dashed lines
 *
 * DIRECTION LOGIC (Hybrid approach for L-shaped rooms):
 * 1. First determine if the wall is HORIZONTAL or VERTICAL (based on angle)
 * 2. Then use position relative to room center to assign direction:
 *    - Horizontal walls: North (above center) or South (below center)
 *    - Vertical walls: East (right of center) or West (left of center)
 * - This ensures horizontal walls are always N/S and vertical walls are always E/W
 * - Works correctly for L-shaped and complex room shapes
 */

import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useRoomItemsByShape } from './hooks/useRoomItemsByShape';
import { isShapeInstalled } from './utils/installStatus';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';
import { Stage, Layer, Rect, Line, Text as KonvaText, Group, Path, Circle as KonvaCircle } from 'react-konva';
import Konva from 'konva';
import { ArrowLeft, Blocks, ChevronLeft, ChevronRight, X, DoorOpen, ZoomIn, ZoomOut, RotateCcw, Home, MousePointer2, ChevronDown, MessageCircle, Ruler, Undo2, Redo2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { useFloorMapStore } from './store';
import { useStageShapes } from './editor/phaseState';
import { ElevationInstructions } from './editor/instructions/ElevationInstructions';
import { InlineCommentPopover } from '@/components/comments/InlineCommentPopover';
import { supabase } from '@/integrations/supabase/client';
import { FloorMapShape, PolygonCoordinates, LineCoordinates, WallObjectCategory, WallRelativePosition } from './types';
import { v2OpeningsAsLegacy } from './editor/geometry/openingSync';
import { WallDirection, getDirectionLabel, getDirectionIcon } from './utils/roomWalls';
import { getAdminDefaults } from './canvas/constants';
import { getPatternImage, onPatternLoad, resolveWallPattern } from './canvas/utils/surfacePatterns';
import { cn } from '@/lib/utils';
import { formatMeasurement } from './utils/formatting';
import { useMeasurement } from "@/contexts/MeasurementContext";
import { wallRelativeToElevation, elevationToWallRelative } from './canvas/utils/wallCoordinates';
import { keepsDoors } from './editor/objects/cabinetDefaults';
import { hostCutouts } from './editor/objects/objectHost';
import { fitIntoHousing, isBuiltInDef } from './editor/objects/housing';
import { getObjectDef, isUnifiedObjectShape, objectColor, objectGrammarContext, objectTint, worldFromWallRelative } from './editor/objects/objectModel';
import { RoomMiniPlan } from './elevation/RoomMiniPlan';
import { wallPages, viewAlongMm, wallDistanceMm, sideOfWall, insideNear } from './elevation/edgeRuns';
import { chainLabelPlaces, objectChains } from './elevation/objectChains';
import { snapAlongWall, wallNeighbours } from './editor/objects/objectSnap';
import { keepInView, settleBottom } from './elevation/placeInView';
import { ElevationObjectRow } from './elevation/ElevationObjectRow';
import { ChainToggle } from './elevation/ChainToggle';
import { SnapToggle } from './editor/SnapToggle';
import { OpeningDetailsPanel } from './details/OpeningDetailsPanel';
import { MultiDetailsPanel } from './details/MultiDetailsPanel';
import { ElevationOpeningHandles } from './elevation/ElevationOpeningHandles';
import { ElevationBandHandle } from './elevation/ElevationBandHandle';
import { wallJointsInView } from './elevation/wallJoints';
import { createRoomItemForPlacedShape } from './utils/roomItemLink';
import { isMirroredCategory } from './editor/sync/roomItemSync';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { execute } from './editor/core/commands';
import { wheelZoomFactor, zoomAbout } from './editor/core/wheelZoom';
import { planCeilingMM } from './editor/geometry/wallHeight';
import { useIsMobile } from '@/hooks/use-mobile';
import { undo as historyUndo, redo as historyRedo, canUndo as historyCanUndo, canRedo as historyCanRedo } from './editor/core/executor';
import { wallFrame, projectOntoWall, openingHeights, nicheOf } from './editor/geometry/openingGeometry';
import { useEditorUiStore } from './editor/state/uiStore';
import { SaveStatus } from './editor/SaveStatus';
import { ElevationResizeHandles } from './elevation/ElevationResizeHandles';
import { ElevationPlinths, ElevationWorktops } from './elevation/ElevationWorktops';
import { ElevationEndPanels } from './elevation/ElevationEndPanels';
import { WallDetailsPanel } from './details/WallDetailsPanel';
import { bandMaterial, sideFinish, wallSideOf, type WallSideKey } from './editor/geometry/wallSides';
import { ObjectDetailsPanel } from './details/ObjectDetailsPanel';
import { WorktopDetailsPanel } from './details/WorktopDetailsPanel';
import { HoverInfoTooltip } from './HoverInfoTooltip';
import { ObjectLibraryPanel, getUnifiedObjectById, ELECTRICAL_OBJECTS, UnifiedObjectDefinition, isElectricalShape } from './objectLibrary';
import { GrammarShape, elevationPrims } from './objectLibrary/grammar';
import { OBJECT_STYLE } from './objectLibrary/grammar/objectStyle';
import { ElevationFloorAndCeiling, ElevationSkirting } from './elevation/ElevationRoomSurfaces';
import { RoomFloorPanel } from './details/RoomFloorPanel';
import { isGlassWall } from './utils/wallGlass';
import { GlassFace } from './elevation/GlassFace';
import { ElevationFreeObjects } from './elevation/ElevationFreeObjects';
import { freeObjectsInView } from './elevation/freeObjects';
import { useElevationSelection } from './elevation/useElevationSelection';
import { ElevationImportDialog } from './elevation/ElevationImportDialog';
import { WallViewsDock } from './editor/ElevationSheetChoice';
import { LengthCompareLines } from './elevation/LengthCompareLines';
import { useImportDock } from './editor/review/dockState';
import { segmentForWall } from './elevation/sheetWalls';
import { ElevationFrontJoints } from './elevation/ElevationFrontJoints';
import { ArrangeMenuItems, useArrangeShortcuts } from './editor/ArrangeMenu';
import { isBoundary } from './utils/wallKind';

interface RoomElevationViewProps {
  room: FloorMapShape;
  onClose: () => void;
  projectId: string;
  /** Optional: Start at a specific wall by ID (when opened from wall selection) */
  initialWallId?: string;
  /** Walked in from another room's mini plan: start on the wall facing this way, nearest `at`. */
  initialFacing?: { direction: string; at: { x: number; y: number } };
  /** Guests on the demo: the details panel explains comments need an account. */
  isDemo?: boolean;
  /** The phone and read-only shares look at the wall; they never build it (Carl 2026-10-20). */
  viewOnly?: boolean;
  /**
   * Lives inside a frame (the landing page's scene): fills its parent instead of the
   * window, and its header keeps the wall, the arrows and zoom. The frame has its own
   * way back to the plan and its own Plan · Vägg · 3D.
   */
  embedded?: boolean;
}



// formatDim moved inside component to use measurement context

/**
 * Represents a room edge (one side of the room polygon)
 */
interface RoomEdge {
  direction: WallDirection;
  /** Start point of the edge */
  start: { x: number; y: number };
  /** End point of the edge */
  end: { x: number; y: number };
  /** Length of this edge in pixels */
  lengthPixels: number;
  /** Edge index in the room polygon */
  edgeIndex: number;
}

/**
 * Wall segment that covers part of a room edge
 */
interface WallSegment {
  wall: FloorMapShape;
  /** Position along the edge (0-1) where the wall starts */
  startT: number;
  /** Position along the edge (0-1) where the wall ends */
  endT: number;
  /** The wall's height in mm */
  heightMM: number;
}

/**
 * Opening (door/window) on a room edge
 */
interface EdgeOpening {
  shape: FloorMapShape;
  /** Position along the edge (0-1) */
  positionT: number;
  /** Width of the opening in pixels */
  widthPixels: number;
  /** Type of opening */
  type: 'door' | 'window' | 'sliding_door';
}

/**
 * Complete data for one direction of the room (legacy - for grouped directions)
 */
interface DirectionData {
  direction: WallDirection;
  /** The room edge(s) for this direction */
  edges: RoomEdge[];
  /** Total length of this side in pixels */
  totalLengthPixels: number;
  /** Wall segments covering this side */
  wallSegments: WallSegment[];
  /** Percentage of the edge covered by walls (0-100) */
  wallCoverage: number;
  /** Openings on this side */
  openings: EdgeOpening[];
  /** Maximum wall height for this direction */
  wallHeightMM: number;
}

/**
 * Data for a single wall segment (edge) of the room
 * Used for segment-based navigation (better for L-shaped rooms)
 */
interface SegmentData {
  /** Unique index of this segment in the room polygon */
  segmentIndex: number;
  /** Human-readable, translated label: "Wall 1", "Wall 2", etc. */
  label: string;
  /** Cardinal direction this segment faces */
  direction: WallDirection;
  /** The room edge for this segment */
  edge: RoomEdge;
  /** Length of this segment in pixels */
  lengthPixels: number;
  /** Length in mm */
  lengthMM: number;
  /** Whether an actual wall covers this edge */
  hasWall: boolean;
  /** Wall covering this edge (if any) — the best (largest-overlap) match */
  wall: FloorMapShape | null;
  /** ALL wall shapes lying along this edge (split/partial walls included) */
  walls: FloorMapShape[];
  /** Wall height in mm */
  wallHeightMM: number;
  /** Openings (doors/windows) on this segment */
  openings: EdgeOpening[];
}

/**
 * Calculate the direction of a room edge based on its angle
 */
function getEdgeDirection(start: { x: number; y: number }, end: { x: number; y: number }): WallDirection {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const angle = Math.atan2(dy, dx) * (180 / Math.PI);

  // Normalize to 0-360
  const normalizedAngle = ((angle % 360) + 360) % 360;

  // Edge direction is perpendicular to the edge itself
  // An edge going left-to-right (angle ~0) faces either north or south
  // We determine this by which side of the room center the edge is on

  // For now, use the edge's orientation:
  // Horizontal edges (angle ~0 or ~180) are north or south walls
  // Vertical edges (angle ~90 or ~270) are east or west walls

  if (normalizedAngle >= 315 || normalizedAngle < 45) {
    // Edge going right - this is the south wall (faces south, looking from inside)
    return 'south';
  } else if (normalizedAngle >= 45 && normalizedAngle < 135) {
    // Edge going down - this is the west wall
    return 'west';
  } else if (normalizedAngle >= 135 && normalizedAngle < 225) {
    // Edge going left - this is the north wall
    return 'north';
  } else {
    // Edge going up - this is the east wall
    return 'east';
  }
}

/**
 * Calculate the center (centroid) of a room polygon
 */
function calculateRoomCenter(points: { x: number; y: number }[]): { x: number; y: number } {
  if (points.length === 0) return { x: 0, y: 0 };

  let sumX = 0;
  let sumY = 0;
  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
  }
  return { x: sumX / points.length, y: sumY / points.length };
}

/**
 * Determine direction using a HYBRID approach that works for L-shaped rooms.
 *
 * Strategy:
 * 1. First, determine if the edge is primarily HORIZONTAL or VERTICAL
 *    based on its angle (orientation)
 * 2. Then use the edge's position relative to room center to disambiguate:
 *    - Horizontal edges: North (if above center) or South (if below center)
 *    - Vertical edges: East (if right of center) or West (if left of center)
 *
 * This is more robust than pure centroid-based or pure orientation-based
 * approaches for complex room shapes like L-shaped rooms.
 */
function getEdgeDirectionHybrid(
  edgeStart: { x: number; y: number },
  edgeEnd: { x: number; y: number },
  roomCenter: { x: number; y: number }
): WallDirection {
  const edgeCenter = {
    x: (edgeStart.x + edgeEnd.x) / 2,
    y: (edgeStart.y + edgeEnd.y) / 2,
  };

  // Calculate edge angle to determine if it's horizontal or vertical
  const dx = edgeEnd.x - edgeStart.x;
  const dy = edgeEnd.y - edgeStart.y;
  const edgeAngle = Math.atan2(dy, dx) * (180 / Math.PI);
  const normalizedAngle = ((edgeAngle % 360) + 360) % 360;

  // Determine if edge is more horizontal or vertical
  // Horizontal: angle close to 0° or 180° (±45°)
  // Vertical: angle close to 90° or 270° (±45°)
  const isHorizontal =
    (normalizedAngle >= 315 || normalizedAngle < 45) ||  // ~0° (right)
    (normalizedAngle >= 135 && normalizedAngle < 225);   // ~180° (left)

  if (isHorizontal) {
    // Horizontal edge: North or South based on Y position
    // In canvas: Y increases downward
    if (edgeCenter.y < roomCenter.y) {
      return 'north';  // Edge is above center → looking north
    } else {
      return 'south';  // Edge is below center → looking south
    }
  } else {
    // Vertical edge: East or West based on X position
    if (edgeCenter.x > roomCenter.x) {
      return 'east';   // Edge is right of center → looking east
    } else {
      return 'west';   // Edge is left of center → looking west
    }
  }
}

/**
 * Check if a point is close to a line segment
 */
function distanceToLineSegment(
  point: { x: number; y: number },
  lineStart: { x: number; y: number },
  lineEnd: { x: number; y: number }
): { distance: number; t: number } {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  const lengthSq = dx * dx + dy * dy;

  if (lengthSq === 0) {
    const dist = Math.sqrt((point.x - lineStart.x) ** 2 + (point.y - lineStart.y) ** 2);
    return { distance: dist, t: 0 };
  }

  let t = ((point.x - lineStart.x) * dx + (point.y - lineStart.y) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));

  const closestX = lineStart.x + t * dx;
  const closestY = lineStart.y + t * dy;

  const distance = Math.sqrt((point.x - closestX) ** 2 + (point.y - closestY) ** 2);
  return { distance, t };
}

/**
 * Analyze a room and extract data for each cardinal direction
 */
function analyzeRoomDirections(
  room: FloorMapShape,
  allShapes: FloorMapShape[],
  pixelsPerMm: number
): DirectionData[] {
  try {
    // Safety check for undefined room or coordinates
    if (!room || !room.coordinates) return [];

    const roomCoords = room.coordinates as PolygonCoordinates;
  if (!roomCoords.points || roomCoords.points.length < 3) return [];

  const roomCenter = calculateRoomCenter(roomCoords.points);
  const defaultWallHeight = 2400;

  // Extract all room edges with their directions
  const allEdges: RoomEdge[] = [];
  for (let i = 0; i < roomCoords.points.length; i++) {
    const start = roomCoords.points[i];
    const end = roomCoords.points[(i + 1) % roomCoords.points.length];

    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.sqrt(dx * dx + dy * dy);

    if (length < 1) continue; // Skip degenerate edges

    const direction = getEdgeDirectionHybrid(start, end, roomCenter);

    allEdges.push({
      direction,
      start,
      end,
      lengthPixels: length,
      edgeIndex: i,
    });
  }

  // Get all walls and openings
  const walls = allShapes.filter(s =>
    (s.type === 'wall' || s.type === 'line') &&
    s.planId === room.planId
  );

  const openings = [...allShapes, ...v2OpeningsAsLegacy(allShapes)].filter(s =>
    ['door_line', 'window_line', 'sliding_door_line'].includes(s.type) &&
    s.planId === room.planId
  );

  // Group edges by direction and calculate data
  const directions: WallDirection[] = ['north', 'east', 'south', 'west'];
  const result: DirectionData[] = [];

  for (const dir of directions) {
    const dirEdges = allEdges.filter(e => e.direction === dir);

    // Calculate total length for this direction
    const totalLength = dirEdges.reduce((sum, e) => sum + e.lengthPixels, 0);

    // Find walls that overlap with these edges
    const wallSegments: WallSegment[] = [];
    let maxWallHeight = defaultWallHeight;

    // Tolerance for wall detection: 200mm (about wall thickness)
    const wallTolerancePixels = 200 * pixelsPerMm;

    for (const edge of dirEdges) {
      // Calculate edge angle for direction matching
      const edgeDx = edge.end.x - edge.start.x;
      const edgeDy = edge.end.y - edge.start.y;
      const edgeAngle = Math.atan2(edgeDy, edgeDx);

      for (const wall of walls) {
        const wallCoords = wall.coordinates as LineCoordinates;
        const wallMid = {
          x: (wallCoords.x1 + wallCoords.x2) / 2,
          y: (wallCoords.y1 + wallCoords.y2) / 2,
        };

        // Check wall angle matches edge angle (same or opposite direction)
        const wallDx = wallCoords.x2 - wallCoords.x1;
        const wallDy = wallCoords.y2 - wallCoords.y1;
        const wallAngle = Math.atan2(wallDy, wallDx);
        const angleDiff = Math.abs(edgeAngle - wallAngle);
        const anglesMatch = angleDiff < 0.2 || Math.abs(angleDiff - Math.PI) < 0.2;

        if (!anglesMatch) continue; // Skip walls not aligned with this edge

        // Check if wall midpoint is close to this edge
        const { distance, t } = distanceToLineSegment(wallMid, edge.start, edge.end);

        if (distance < wallTolerancePixels) { // tolerance in mm-based pixels
          // Calculate where the wall covers the edge
          const wallStart = { x: wallCoords.x1, y: wallCoords.y1 };
          const wallEnd = { x: wallCoords.x2, y: wallCoords.y2 };

          const startResult = distanceToLineSegment(wallStart, edge.start, edge.end);
          const endResult = distanceToLineSegment(wallEnd, edge.start, edge.end);

          const startT = Math.min(startResult.t, endResult.t);
          const endT = Math.max(startResult.t, endResult.t);

          wallSegments.push({
            wall,
            startT,
            endT,
            heightMM: wall.heightMM || defaultWallHeight,
          });

          if (wall.heightMM && wall.heightMM > maxWallHeight) {
            maxWallHeight = wall.heightMM;
          }
        }
      }
    }

    // Calculate wall coverage
    // Merge overlapping segments and calculate total coverage
    const sortedSegments = [...wallSegments].sort((a, b) => a.startT - b.startT);
    let coverage = 0;
    let currentEnd = 0;

    for (const seg of sortedSegments) {
      if (seg.startT > currentEnd) {
        coverage += seg.endT - seg.startT;
        currentEnd = seg.endT;
      } else if (seg.endT > currentEnd) {
        coverage += seg.endT - currentEnd;
        currentEnd = seg.endT;
      }
    }

    // Find openings on these edges
    const edgeOpenings: EdgeOpening[] = [];

    // Tolerance for opening detection: 150mm (about half a wall thickness)
    const tolerancePixels = 150 * pixelsPerMm;

    for (const edge of dirEdges) {
      // Calculate edge angle for direction matching
      const edgeDx = edge.end.x - edge.start.x;
      const edgeDy = edge.end.y - edge.start.y;
      const edgeAngle = Math.atan2(edgeDy, edgeDx);

      for (const opening of openings) {
        const openingCoords = opening.coordinates as LineCoordinates;
        const openingMid = {
          x: (openingCoords.x1 + openingCoords.x2) / 2,
          y: (openingCoords.y1 + openingCoords.y2) / 2,
        };

        const { distance, t } = distanceToLineSegment(openingMid, edge.start, edge.end);

        // Check distance is within tolerance (in proper mm-based pixels)
        if (distance < tolerancePixels) {
          const openingDx = openingCoords.x2 - openingCoords.x1;
          const openingDy = openingCoords.y2 - openingCoords.y1;
          const openingWidth = Math.sqrt(openingDx * openingDx + openingDy * openingDy);
          const openingAngle = Math.atan2(openingDy, openingDx);

          // Also check that the opening is aligned with the edge (same or opposite direction)
          const angleDiff = Math.abs(edgeAngle - openingAngle);
          const anglesMatch = angleDiff < 0.3 || Math.abs(angleDiff - Math.PI) < 0.3;

          if (!anglesMatch) continue; // Skip openings not aligned with this edge

          let type: 'door' | 'window' | 'sliding_door' = 'door';
          if (opening.type === 'window_line') type = 'window';
          else if (opening.type === 'sliding_door_line') type = 'sliding_door';

          edgeOpenings.push({
            shape: opening,
            positionT: t,
            widthPixels: openingWidth,
            type,
          });
        }
      }
    }

    result.push({
      direction: dir,
      edges: dirEdges,
      totalLengthPixels: totalLength,
      wallSegments,
      wallCoverage: totalLength > 0 ? (coverage * 100) : 0,
      openings: edgeOpenings,
      wallHeightMM: maxWallHeight,
    });
  }

  return result;
  } catch (error) {
    console.error('Error in analyzeRoomDirections:', error, { room, allShapes: allShapes?.length, pixelsPerMm });
    return [];
  }
}

/**
 * Analyze a room and extract data for EACH individual wall segment.
 * This is better for L-shaped and complex rooms where N/S/E/W grouping doesn't work well.
 */
function analyzeRoomSegments(
  room: FloorMapShape,
  allShapes: FloorMapShape[],
  pixelsPerMm: number,
  wallName: (n: number) => string
): SegmentData[] {
  try {
    // Safety check for undefined room or coordinates
    if (!room || !room.coordinates) return [];

    const roomCoords = room.coordinates as PolygonCoordinates;
  if (!roomCoords.points || roomCoords.points.length < 3) return [];

  const roomCenter = calculateRoomCenter(roomCoords.points);
  const defaultWallHeight = 2400;

  // Get all walls and openings
  const walls = allShapes.filter(s =>
    (s.type === 'wall' || s.type === 'line') &&
    s.planId === room.planId
  );

  const openings = [...allShapes, ...v2OpeningsAsLegacy(allShapes)].filter(s =>
    ['door_line', 'window_line', 'sliding_door_line'].includes(s.type) &&
    s.planId === room.planId
  );

  // Tolerances
  const openingTolerancePixels = 150 * pixelsPerMm;

  // One page per wall RUN: edges on one line backed by the same wall are one
  // wall (a notch or pillar no longer splits it), notch sides and returns are
  // no page. An edge can be backed by several wall shapes (walls split at
  // junctions, partial redraws, long shared walls) — all of them are kept so
  // objects attached to any of them show.
  const wallById = new Map(walls.map((w) => [w.id, w]));
  // A room boundary is no wall to look at: the view there is open, as without a wall.
  const wallLines = walls.filter((w) => !isBoundary(w)).map((w) => ({ id: w.id, ...(w.coordinates as LineCoordinates), thicknessMM: w.thicknessMM }));

  const segments: SegmentData[] = [];
  for (const page of wallPages(roomCoords.points, wallLines, pixelsPerMm)) {
    const { start, end } = page;
    const i = page.edgeIndex;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthPixels = Math.sqrt(dx * dx + dy * dy);
    const edgeAngle = Math.atan2(dy, dx);
    const direction = getEdgeDirectionHybrid(start, end, roomCenter);

    const edge: RoomEdge = {
      direction,
      start,
      end,
      lengthPixels,
      edgeIndex: i,
    };

    const segWalls = page.wallIds.map((id) => wallById.get(id)!).filter(Boolean);
    const foundWall = segWalls[0] ?? null;
    const wallHeight = foundWall?.heightMM || defaultWallHeight;

    // Find openings on this edge
    const edgeOpenings: EdgeOpening[] = [];

    for (const opening of openings) {
      const openingCoords = opening.coordinates as LineCoordinates;
      const openingMid = {
        x: (openingCoords.x1 + openingCoords.x2) / 2,
        y: (openingCoords.y1 + openingCoords.y2) / 2,
      };

      const { distance, t } = distanceToLineSegment(openingMid, start, end);

      if (distance < openingTolerancePixels) {
        const openingDx = openingCoords.x2 - openingCoords.x1;
        const openingDy = openingCoords.y2 - openingCoords.y1;
        const openingWidth = Math.sqrt(openingDx * openingDx + openingDy * openingDy);
        const openingAngle = Math.atan2(openingDy, openingDx);

        // Check angle alignment
        const angleDiff = Math.abs(edgeAngle - openingAngle);
        const anglesMatch = angleDiff < 0.3 || Math.abs(angleDiff - Math.PI) < 0.3;

        if (!anglesMatch) continue;

        let type: 'door' | 'window' | 'sliding_door' = 'door';
        if (opening.type === 'window_line') type = 'window';
        else if (opening.type === 'sliding_door_line') type = 'sliding_door';

        edgeOpenings.push({
          shape: opening,
          positionT: t,
          widthPixels: openingWidth,
          type,
        });
      }
    }

    segments.push({
      segmentIndex: i,
      label: wallName(segments.length + 1),
      direction,
      edge,
      lengthPixels,
      lengthMM: lengthPixels / pixelsPerMm,
      hasWall: foundWall !== null,
      wall: foundWall,
      walls: segWalls,
      wallHeightMM: wallHeight,
      openings: edgeOpenings,
    });
  }

  return segments;
  } catch (error) {
    console.error('Error in analyzeRoomSegments:', error, { room, allShapes: allShapes?.length, pixelsPerMm });
    return [];
  }
}

// Direction colors
/** Screen px within which a dragged object catches an edge or a height. */
const ELEVATION_SNAP_PX = 8;
/** How far (screen px) a click in the wall view reaches to a corner, a neighbour or a height. */
const ELEVATION_CLICK_REACH_PX = 20;


/**
 * Get fill color for object category in elevation view
 */
const getCategoryColor = (category?: WallObjectCategory): string => {
  const colors: Record<string, string> = {
    floor_cabinet: '#d4a574',    // Wood brown
    wall_cabinet: '#c4956a',     // Lighter wood
    countertop: '#e5e7eb',       // Gray stone
    appliance_floor: '#f3f4f6',  // White/silver
    appliance_wall: '#f3f4f6',
    decoration: '#ddd6fe',       // Light purple
    electrical_outlet: '#fef3c7', // Warm yellow (electrical)
    electrical_switch: '#fef3c7', // Warm yellow (electrical)
    custom: '#e5e7eb',           // Default gray
  };
  return colors[category || 'custom'] || '#e5e7eb';
};

/**
 * Get stroke color for object category in elevation view
 */
const getCategoryStroke = (category?: WallObjectCategory): string => {
  const colors: Record<string, string> = {
    floor_cabinet: '#92400e',    // Dark brown
    wall_cabinet: '#78350f',     // Darker brown
    countertop: '#6b7280',       // Gray
    appliance_floor: '#374151',  // Dark gray
    appliance_wall: '#374151',
    decoration: '#7c3aed',       // Purple
    electrical_outlet: '#d97706', // Amber (electrical)
    electrical_switch: '#d97706', // Amber (electrical)
    custom: '#6b7280',           // Default gray
  };
  return colors[category || 'custom'] || '#6b7280';
};

export const RoomElevationView: React.FC<RoomElevationViewProps> = ({
  room: openedRoom,
  onClose,
  projectId,
  initialWallId,
  initialFacing,
  isDemo,
  viewOnly = false,
  embedded = false,
}) => {
  const { t } = useTranslation();
  const ms = useMeasurement();
  // Millimetres, as in the plan: "3.45 m" here and "3 450 mm" there read as two
  // different walls (C-F07/CW-F20). Imperial only when chosen.
  const formatDim = (value: number): string =>
    ms.system === 'metric' ? `${Math.round(value).toLocaleString('sv-SE')} mm` : ms.fmtLength(value);
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);

  const allShapes = useFloorMapStore((s) => s.shapes);
  // The plan's fasning stage (Visning): the wall shows the rivningsplan or the finished wall; saving keeps every shape.
  const shapes = useStageShapes(allShapes);
  const isPhone = useIsMobile();
  // The room as it is now, not as it was when the view opened: a wall given a new length from a wall view
  // redraws here at once (blind review 21 okt: the view still said 3 500 after the wall became 3 800).
  const room = useMemo(() => shapes.find((s) => s.id === openedRoom.id) ?? openedRoom, [shapes, openedRoom]);
  const scaleSettings = useFloorMapStore((s) => s.scaleSettings);
  const currentPlanId = useFloorMapStore((s) => s.currentPlanId);
  const showSurfacePatterns = useFloorMapStore((s) => s.projectSettings.showSurfacePatterns);
  const { pixelsPerMm } = scaleSettings;
  const adminDefaults = getAdminDefaults();

  // Track which object is being dragged and its current position
  const [draggingObjectId, setDraggingObjectId] = useState<string | null>(null);
  const [dragPosition, setDragPosition] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  /** Blue guide lines (px) where the dragged object snapped: x = vertical lines, y = horizontal. */
  const [dragSnapLines, setDragSnapLines] = useState<{ xs: number[]; ys: { y: number; label: string | null }[] } | null>(null);

  // Ref to immediately block Stage dragging (state update is async, ref is sync)
  const isDraggingObjectRef = useRef(false);

  // Manual pan state (replacing Stage's built-in drag which conflicts with object drag)
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);


  // Unified object placement (new SVG-based library)
  const [selectedUnifiedObject, setSelectedUnifiedObject] = useState<UnifiedObjectDefinition | null>(null);
  const [objectLibraryOpen, setObjectLibraryOpen] = useState(false);
  // v2 shell: compact left tool rail (same look as the floor-plan rail)
  // replaces the amber placement strip.
  useArrangeShortcuts(true);
  // The wall view writes through the executor, so its edits, the details
  // panel's and the plan's share ONE history.
  const { updateShape, updateShapeWallRelative, addShape, deleteShape, undo, redo, canUndo, canRedo } = useMemo(
    () => ({
      updateShape: (id: string, updates: Partial<FloorMapShape>) => execute('shape.update', { id, updates }),
      updateShapeWallRelative: (id: string, wallRelative: Partial<WallRelativePosition>) => {
        const current = useFloorMapStore.getState().shapes.find((s) => s.id === id)?.wallRelative;
        execute('shape.update', { id, updates: { wallRelative: { ...current, ...wallRelative } as WallRelativePosition } });
      },
      addShape: (shape: FloorMapShape) => {
        execute('shape.add', { shape });
      },
      deleteShape: (id: string) => execute('shape.delete', { ids: [id], confirmed: true }),
      undo: () => {
        historyUndo();
      },
      redo: () => {
        historyRedo();
      },
      canUndo: historyCanUndo,
      canRedo: historyCanRedo,
    }),
    []
  );
  // v2: opening placement directly in the wall view (door/window/sliding/passage)
  type OpeningKind = 'door' | 'window' | 'sliding' | 'passage';
  const [selectedOpeningKind, setSelectedOpeningKind] = useState<OpeningKind | null>(null);
  const [openingMenuOpen, setOpeningMenuOpen] = useState(false);
  // v2: text annotations on the wall (sticky-note style, wall-anchored)
  const [textPlacementArmed, setTextPlacementArmed] = useState(false);
  // The chain over the units (F217): on unless switched off from the rail.
  const [showChains, setShowChains] = useState(true);
  const [textEditShapeId, setTextEditShapeId] = useState<string | null>(null);
  const [textDraft, setTextDraft] = useState('');
  // v2: selected opening in the wall view (slide/width/flip/delete editing)
  const [selectedElevOpeningId, setSelectedElevOpeningId] = useState<string | null>(null);


  // State
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [currentSegmentIndex, setCurrentSegmentIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [initialIndexSet, setInitialIndexSet] = useState(false);

  // Touch/swipe state
  const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(null);
  const [isSwiping, setIsSwiping] = useState(false);
  const [swipeOffset, setSwipeOffset] = useState(0);

  // Selected object state (for details panel)
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);

  // Comments state - stores comment counts and resolved status per object
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [resolvedStatus, setResolvedStatus] = useState<Record<string, boolean>>({});
  const [activeComment, setActiveComment] = useState<{ objectId: string; position: { x: number; y: number } } | null>(null);
  const [showContextMenu, setShowContextMenu] = useState<{ x: number; y: number; objectId: string } | null>(null);

  // Clipboard for copy/paste
  const [clipboard, setClipboard] = useState<FloorMapShape | null>(null);

  // Hover info tooltip state
  const [hoveredObjectId, setHoveredObjectId] = useState<string | null>(null);
  const [hoverMousePosition, setHoverMousePosition] = useState<{ x: number; y: number } | null>(null);

  // Measure tool state
  const [isMeasureActive, setIsMeasureActive] = useState(false);
  const [isMeasuring, setIsMeasuring] = useState(false);
  const [measureStart, setMeasureStart] = useState<{ x: number; y: number } | null>(null);
  const [measureEnd, setMeasureEnd] = useState<{ x: number; y: number } | null>(null);

  // Analyze room segments - returns one entry per wall segment (better for L-shaped rooms)
  const segmentData = useMemo(() => {
    return analyzeRoomSegments(room, shapes, pixelsPerMm, (n) =>
      t('roomElevation.wallName', 'Wall {{n}}', { n }),
    );
  }, [room, shapes, pixelsPerMm, t]);

  const currentSegment = segmentData[currentSegmentIndex];

  // Objects attached to the current wall segment. The run can be backed by
  // several wall shapes (split walls, a wall broken by a notch) — include
  // objects hosted on ANY of them, re-expressed along the view (the room edge,
  // which may start elsewhere and run the other way than the wall). Objects on
  // the far face of the wall belong to the neighbouring room's view.
  // planId matching is tolerant (legacy shapes lack planId).
  const segmentObjects = useMemo(() => {
    const primary = currentSegment?.wall;
    if (!primary) return [];
    const segWalls = currentSegment.walls?.length ? currentSegment.walls : [primary];
    const byId = new Map(segWalls.map((w) => [w.id, w]));
    const roomPts = (room?.coordinates as PolygonCoordinates | undefined)?.points ?? [];
    const inside = insideNear(currentSegment.edge, roomPts, 100 * pixelsPerMm);

    return shapes
      .filter(
        (s) =>
          s.wallRelative?.wallId &&
          byId.has(s.wallRelative.wallId) &&
          (!s.planId || !room?.planId || s.planId === room.planId)
      )
      .flatMap((s) => {
        const host = byId.get(s.wallRelative!.wallId)!;
        const derived = worldFromWallRelative(s.wallRelative!, host);
        if (!derived) return [s];
        const hc = host.coordinates as LineCoordinates;
        const halfThick = ((host.thicknessMM ?? 150) / 2 + 10) * pixelsPerMm;
        const perp = Math.abs(
          ((derived.center.x - hc.x1) * -(hc.y2 - hc.y1) + (derived.center.y - hc.y1) * (hc.x2 - hc.x1)) /
            (Math.hypot(hc.x2 - hc.x1, hc.y2 - hc.y1) || 1)
        );
        if (
          !s.metadata?.placedInElevation &&
          perp > halfThick &&
          sideOfWall(hc, derived.center) !== sideOfWall(hc, inside)
        ) {
          return [];
        }
        const along = viewAlongMm(currentSegment.edge, derived.center, pixelsPerMm);
        // A wall shared with the next room (kitchen and bathroom on one line): what stands wholly
        // past this room's stretch of it belongs to the other room's view, not this one.
        const lengthMM = Math.hypot(currentSegment.edge.end.x - currentSegment.edge.start.x, currentSegment.edge.end.y - currentSegment.edge.start.y) / pixelsPerMm;
        const halfW = s.wallRelative!.width / 2;
        if (along + halfW <= 0 || along - halfW >= lengthMM) return [];
        return [{ ...s, wallRelative: { ...s.wallRelative!, distanceFromWallStart: along - s.wallRelative!.width / 2 } }];
      });
  }, [currentSegment, shapes, room, pixelsPerMm]);
  const segmentWallIds = useMemo(
    () => (currentSegment?.walls?.length ? currentSegment.walls : currentSegment?.wall ? [currentSegment.wall] : []).map((w) => w.id),
    [currentSegment]
  );
  const itemsByShape = useRoomItemsByShape(segmentObjects, !isDemo);

  // Free objects in the room (no wall of their own), seen toward this wall.
  const freeObjects = useMemo(() => {
    const roomPts = (room?.coordinates as PolygonCoordinates | undefined)?.points ?? [];
    if (!currentSegment?.wall || roomPts.length < 3) return [];
    return freeObjectsInView(shapes, roomPts, currentSegment.edge, insideNear(currentSegment.edge, roomPts, 100 * pixelsPerMm), pixelsPerMm, room?.planId, currentSegment.wallHeightMM);
  }, [currentSegment, shapes, room, pixelsPerMm]);

  const segmentObjectIds = useMemo(
    () => segmentObjects.filter((o) => o.type !== 'text').map((o) => o.id),
    [segmentObjects]
  );
  const elevSel = useElevationSelection(segmentObjectIds, selectedObjectId, setSelectedObjectId, currentSegmentIndex);
  // Selecting a cabinet (or several) leaves the worktop: one thing selected at a time.
  useEffect(() => {
    if (selectedObjectId || elevSel.multiIds.length) useEditorUiStore.getState().setWorktopDetailsIds(null);
  }, [selectedObjectId, elevSel.multiIds.length]);
  // Another wall, or leaving the wall view, closes it too.
  useEffect(() => () => useEditorUiStore.getState().setWorktopDetailsIds(null), [currentSegmentIndex]);

  // Which face of the wall this view looks at: the one the room is on. Its
  // own finish (paint, lower band) is what the view paints.
  const viewedSide: WallSideKey = useMemo(() => {
    const wall = currentSegment?.wall;
    const roomPts = (room?.coordinates as PolygonCoordinates | undefined)?.points ?? [];
    if (!wall || !currentSegment || roomPts.length < 3) return 'front';
    return wallSideOf(wall, insideNear(currentSegment.edge, roomPts, 100 * pixelsPerMm));
  }, [currentSegment, room, pixelsPerMm]);
  const wallJoints = useMemo(
    () => (currentSegment?.wall ? wallJointsInView(shapes, segmentWallIds, viewedSide, currentSegment.edge, pixelsPerMm, currentSegment.lengthMM) : []),
    [shapes, segmentWallIds, viewedSide, currentSegment, pixelsPerMm]
  );
  // A face two rooms share: the part towards this room, with the room's own finish if it has one.
  const viewedFinish = currentSegment?.wall ? sideFinish(currentSegment.wall, viewedSide, room?.id) : undefined;
  const [elevationImportOpen, setElevationImportOpen] = useState(false);
  const pendingWallImport = useEditorUiStore((s) => s.pendingWallImport);
  const historyCanUndoNow = useEditorUiStore((s) => s.canUndo);
  const historyCanRedoNow = useEditorUiStore((s) => s.canRedo);
  const objectDetailsOpenId = useEditorUiStore((s) => s.objectDetailsId);
  const [preloadedSheet, setPreloadedSheet] = useState<{ bytes: Uint8Array; name: string; view?: { x0: number; floorY: number } } | null>(null);
  // A wall view sheet chosen on the plan opens here, on the wall it fits, already read.
  useEffect(() => {
    if (!pendingWallImport) return;
    if (currentSegment?.wall?.id !== pendingWallImport.wallId) {
      // The dock's next view is another wall of this room: walk there, the sheet follows.
      const index = segmentForWall(segmentData, pendingWallImport.wallId, pendingWallImport.at);
      if (index >= 0 && index !== currentSegmentIndex) setCurrentSegmentIndex(index);
      return;
    }
    useEditorUiStore.getState().setPendingWallImport(null);
    if (pendingWallImport.peek) return;
    setPreloadedSheet({ bytes: pendingWallImport.bytes, name: pendingWallImport.name, view: pendingWallImport.view });
    setElevationImportOpen(true);
    // segmentData/currentSegmentIndex: read when a sheet arrives, not followed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingWallImport, currentSegment?.wall?.id]);
  const lengthCompare = useImportDock((s) => s.compare);
  // Another wall while a sheet's view is asked about: the question belonged to the wall you left, so it
  // closes and the import's panel shows the view's wall again (blind review 22 okt: "Välj PDF" took its place).
  const askedWallId = useRef<string | null>(null);
  useEffect(() => {
    const id = currentSegment?.wall?.id ?? null;
    if (elevationImportOpen && preloadedSheet && askedWallId.current && askedWallId.current !== id) {
      setElevationImportOpen(false);
      setPreloadedSheet(null);
    }
    askedWallId.current = elevationImportOpen ? id : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSegment?.wall?.id, elevationImportOpen]);
  const openWallDetails = () => {
    if (currentSegment?.wall) useEditorUiStore.getState().setWallDetailsId(currentSegment.wall.id, viewedSide, room?.id ?? null);
  };
  const viewedBand = viewedFinish?.lower ?? null;
  const viewedBandPreset = viewedBand ? bandMaterial(viewedBand.material) : null;
  const viewedBandImg = viewedBandPreset?.pattern ? getPatternImage(viewedBandPreset.pattern) : null;
  const facePaint = viewedFinish?.color ?? room?.wallSurfaceColor ?? null;

  /**
   * A position picked in the view (mm from the view's left end) → the wall it
   * lands on and its wall-relative distance/offset there. In a run of several
   * walls the wall under the object's centre hosts it; the offset puts the
   * object's back on the room's face of the wall.
   */
  const hostAt = useCallback(
    (viewLeftMm: number, widthMm: number, depthMm: number) => {
      const seg = currentSegment;
      const primary = seg?.wall;
      if (!seg || !primary) return null;
      const candidates = seg.walls?.length ? seg.walls : [primary];
      const host =
        candidates.find((w) => {
          const c = w.coordinates as LineCoordinates;
          const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / pixelsPerMm;
          const d = wallDistanceMm(seg.edge, c, viewLeftMm, widthMm, pixelsPerMm) + widthMm / 2;
          return d >= 0 && d <= L;
        }) ?? primary;
      const c = host.coordinates as LineCoordinates;
      const roomPts = (room?.coordinates as PolygonCoordinates | undefined)?.points ?? [];
      const side = sideOfWall(c, insideNear(seg.edge, roomPts, 100 * pixelsPerMm));
      const halfThick = (host.thicknessMM ?? 150) / 2;
      return {
        wall: host,
        distanceFromWallStart: wallDistanceMm(seg.edge, c, viewLeftMm, widthMm, pixelsPerMm),
        perpendicularOffset: side > 0 ? halfThick : -halfThick - depthMm,
      };
    },
    [currentSegment, room, pixelsPerMm]
  );


  // The rooms around this one, faint in the mini plan so the room reads in place.
  const miniPlanNeighbours = useMemo(
    () =>
      shapes
        .filter((s) => s.type === 'room' && s.id !== room?.id && s.planId === room?.planId)
        .map((s) => ({ id: s.id, name: s.name?.trim() || null, points: (s.coordinates as PolygonCoordinates).points ?? [] }))
        .filter((n) => n.points.length >= 3),
    [shapes, room?.id, room?.planId]
  );

  // Set initial segment based on initialWallId
  useEffect(() => {
    if (initialWallId && !initialIndexSet && segmentData.length > 0) {
      // Find which segment contains this wall ID
      // A page can be backed by several walls (a run): the clicked wall may be any of them. One wall can
      // back several pages (a long wall past a niche): the one nearest where the request points.
      const index = segmentForWall(segmentData, initialWallId, initialFacing?.at);
      if (index >= 0 || !initialFacing) {
        if (index >= 0) setCurrentSegmentIndex(index);
        setInitialIndexSet(true);
        return;
      }
      // The wall is on no page here: look the way the request points instead.
    }
    if (initialFacing && !initialIndexSet && segmentData.length > 0) {
      // Keep looking the same way as in the room you came from; with several
      // walls that way (an L-room), the one nearest where you clicked; with
      // none, the nearest wall at all.
      const distTo = (seg: (typeof segmentData)[number]) => {
        const { start: a, end: b } = seg.edge;
        const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
        const t = Math.max(0, Math.min(1, ((initialFacing.at.x - a.x) * (b.x - a.x) + (initialFacing.at.y - a.y) * (b.y - a.y)) / L2));
        return Math.hypot(initialFacing.at.x - (a.x + t * (b.x - a.x)), initialFacing.at.y - (a.y + t * (b.y - a.y)));
      };
      const byDistance = segmentData.map((seg, i) => ({ seg, i })).sort((p, q) => distTo(p.seg) - distTo(q.seg));
      const sameWay = byDistance.filter(({ seg }) => seg.direction === initialFacing.direction);
      const pick = (sameWay.find(({ seg }) => seg.hasWall) ?? sameWay[0] ?? byDistance[0])?.i;
      if (pick !== undefined) setCurrentSegmentIndex(pick);
      setInitialIndexSet(true);
    }
  }, [initialWallId, initialFacing, segmentData, initialIndexSet]);

  // Handle container resize
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.offsetWidth,
          height: containerRef.current.offsetHeight - 80,
        });
      }
    };

    updateDimensions();
    // The details panel opening beside the canvas narrows it without a window resize.
    const observer = new ResizeObserver(updateDimensions);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Fetch comment counts for objects on the current segment
  useEffect(() => {
    const fetchCommentData = async () => {
      if (segmentObjects.length === 0) return;

      const objectIds = segmentObjects.map(obj => obj.id);

      try {
        // First try with is_resolved column, fallback to without it
        let data;
        let error;

        // Try fetching with is_resolved (new schema)
        const result = await supabase
          .from('comments')
          .select('drawing_object_id, is_resolved')
          .in('drawing_object_id', objectIds);

        if (result.error?.code === '42703') {
          // Column doesn't exist yet, fetch without it
          const fallbackResult = await supabase
            .from('comments')
            .select('drawing_object_id')
            .in('drawing_object_id', objectIds);
          data = fallbackResult.data;
          error = fallbackResult.error;
        } else {
          data = result.data;
          error = result.error;
        }

        if (error) {
          console.error('Error fetching comment data:', error);
          return;
        }

        // Count comments and track resolved status per object
        const counts: Record<string, number> = {};
        const resolved: Record<string, boolean> = {};

        data?.forEach((row: { drawing_object_id: string | null; is_resolved?: boolean }) => {
          if (row.drawing_object_id) {
            counts[row.drawing_object_id] = (counts[row.drawing_object_id] || 0) + 1;
            // Thread is resolved if any comment is marked resolved
            if (row.is_resolved) {
              resolved[row.drawing_object_id] = true;
            }
          }
        });

        setCommentCounts(counts);
        setResolvedStatus(resolved);
      } catch (err) {
        console.error('Error fetching comment data:', err);
      }
    };

    fetchCommentData();
  }, [segmentObjects]);

  // A deletion says how to get it back, as on the plan (blind review 4 nov: "Objekt borttaget" with no way back).
  const undoAction = useCallback(() => ({ label: t('common.undo', 'Ångra'), onClick: () => historyUndo() }), [t]);
  const removeSelectedObject = useCallback(() => {
    if (!selectedObjectId) return;
    deleteShape(selectedObjectId);
    setSelectedObjectId(null);
    toast.success(t('elevation.objectDeleted', 'Objekt borttaget'), { action: undoAction() });
  }, [selectedObjectId, deleteShape, undoAction, t]);

  // ⌘S and a confirmed note: save now, through the plan's autosave queue (`ViewAutosave`).
  // Everything else is saved by itself a moment after the change, as on the plan.
  const handleSave = useCallback(() => {
    void useEditorUiStore.getState().saveNow?.();
  }, []);

  // Keyboard shortcuts (undo, redo, delete, copy, paste, save)
  useEffect(() => {
    const isMac = typeof navigator !== 'undefined' && navigator.platform.toUpperCase().indexOf('MAC') >= 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Check if typing in input
      const target = e.target as HTMLElement;
      const isTyping = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;

      // Use Cmd on Mac, Ctrl on Windows
      const modKey = isMac ? e.metaKey : e.ctrlKey;
      const isZKey = e.key.toLowerCase() === 'z' || e.code === 'KeyZ';

      // Escape - deselect and close context menu. Not preventDefault: the
      // navigation handler below reads defaultPrevented as "a panel took this
      // Escape", and both listen on window in whatever order React last
      // registered them — so eating it here left a placement armed at random.
      if (e.key === 'Escape' && !isTyping) {
        // The multi panel takes the first Escape (it prevents default); the next clears.
        if (elevSel.multiIds.length && !e.defaultPrevented) elevSel.clear();
        setSelectedObjectId(null);
        setShowContextMenu(null);
        setActiveComment(null);
      }

      // Delete key - delete the selected objects, several in one undo step
      if (viewOnly) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && !isTyping && elevSel.multiIds.length) {
        e.preventDefault();
        const ids = elevSel.multiIds;
        execute('shape.delete', { ids, confirmed: true });
        elevSel.clear();
        toast.success(t('elevation.objectsDeleted', '{{count}} objekt borttagna', { count: ids.length }), { action: undoAction() });
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !isTyping && selectedObjectId) {
        e.preventDefault();
        removeSelectedObject();
      }

      // Undo: Cmd+Z (Mac) or Ctrl+Z (Windows)
      if (modKey && isZKey && !e.shiftKey && !isTyping) {
        e.preventDefault();
        if (canUndo()) {
          undo();
          toast.success(t('common.undone', 'Ångrad'));
        } else {
          toast.info(t('common.nothingToUndo', 'Inget att ångra'));
        }
      }

      // Redo: Cmd+Shift+Z (Mac) or Ctrl+Y (Windows)
      if (!isTyping && modKey) {
        const isYKey = e.key.toLowerCase() === 'y' || e.code === 'KeyY';
        const isRedoKey = (isMac && e.shiftKey && isZKey) || (!isMac && isYKey);

        if (isRedoKey) {
          e.preventDefault();
          if (canRedo()) {
            redo();
            toast.success(t('common.redone', 'Gjort om'));
          } else {
            toast.info(t('common.nothingToRedo', 'Inget att göra om'));
          }
        }
      }

      // Copy: Cmd+C (Mac) or Ctrl+C (Windows)
      if (modKey && e.key.toLowerCase() === 'c' && !isTyping && selectedObjectId) {
        e.preventDefault();
        const objectToCopy = segmentObjects.find(obj => obj.id === selectedObjectId);
        if (objectToCopy) {
          setClipboard(objectToCopy);
          toast.success(t('elevation.objectCopied', 'Objekt kopierat'));
        }
      }

      // Paste: Cmd+V (Mac) or Ctrl+V (Windows)
      if (modKey && e.key.toLowerCase() === 'v' && !isTyping && clipboard && currentSegment?.wall) {
        e.preventDefault();

        // Create new object with offset
        const newId = uuidv4();
        const OFFSET_MM = 100; // 10cm offset

        const newShape: FloorMapShape = {
          ...clipboard,
          id: newId,
          planId: currentPlanId || clipboard.planId,
          wallRelative: clipboard.wallRelative ? {
            ...clipboard.wallRelative,
            wallId: currentSegment.wall.id, // Attach to current wall
            distanceFromWallStart: (clipboard.wallRelative.distanceFromWallStart || 0) + OFFSET_MM,
          } : undefined,
        };

        addShape(newShape);
        setSelectedObjectId(newId);
        toast.success(t('elevation.objectPasted', 'Objekt klistrat in'));
      }

      // Save: Cmd+S (Mac) or Ctrl+S (Windows)
      if (modKey && e.key.toLowerCase() === 's' && !isTyping) {
        e.preventDefault();
        handleSave();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedObjectId, elevSel, clipboard, currentSegment, segmentObjects, currentPlanId, deleteShape, undo, redo, canUndo, canRedo, addShape, handleSave, t, viewOnly, removeSelectedObject, undoAction]);

  // Navigation (segment-based)
  const goToPreviousSegment = useCallback(() => {
    if (segmentData.length === 0) return;
    setCurrentSegmentIndex((prev) => (prev - 1 + segmentData.length) % segmentData.length);
    setPanX(0);
    setPanY(0);
  }, [segmentData.length]);

  const goToNextSegment = useCallback(() => {
    if (segmentData.length === 0) return;
    setCurrentSegmentIndex((prev) => (prev + 1) % segmentData.length);
    setPanX(0);
    setPanY(0);
  }, [segmentData.length]);

  const goToSegment = useCallback((index: number) => {
    setCurrentSegmentIndex(index);
    setPanX(0);
    setPanY(0);
  }, []);

  // Zoom controls
  const handleZoomIn = useCallback(() => {
    setZoom((prev) => Math.min(prev * 1.2, 3));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((prev) => Math.max(prev / 1.2, 0.3));
  }, []);

  const resetView = useCallback(() => {
    setZoom(1);
    setPanX(0);
    setPanY(0);
  }, []);

  // Toggle measure tool
  const toggleMeasureTool = useCallback(() => {
    setIsMeasureActive(prev => {
      if (prev) {
        // Deactivating - clear measurement
        setMeasureStart(null);
        setMeasureEnd(null);
      }
      return !prev;
    });
  }, []);

  // Manual pan handlers (replaces Stage's built-in drag to avoid conflicts)
  const handleStageMouseDown = useCallback((e: Konva.KonvaEventObject<MouseEvent>) => {
    const stage = e.target.getStage();
    if (!stage) return;

    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    // MEASURE TOOL - Always handle first, regardless of what's under cursor
    if (isMeasureActive) {
      e.cancelBubble = true;
      // Transform to canvas coordinates (accounting for zoom and pan)
      const pos = {
        x: (pointer.x - panX) / zoom,
        y: (pointer.y - panY) / zoom,
      };
      setIsMeasuring(true);
      setMeasureStart(pos);
      setMeasureEnd(pos);
      return;
    }

    // Empty = anything but an object: the wall face and its paint count too,
    // and an opening that is not selected. (A selected opening, grips and
    // handles stop the event before it gets here.)
    const clickedOnEmpty = !e.target.findAncestor(
      (n: Konva.Node) => n.name().startsWith('elev-obj-'),
      true
    );

    if (clickedOnEmpty) useEditorUiStore.getState().setWorktopDetailsIds(null);
    if (clickedOnEmpty && !isDraggingObjectRef.current) {
      panStartRef.current = { x: pointer.x, y: pointer.y, panX, panY };
      // Like the plan: a drag on empty wall draws a selection box; Space held
      // or the middle button pans. An armed placement keeps the old pan.
      const armed = selectedUnifiedObject || selectedOpeningKind || textPlacementArmed;
      if (!armed && !elevSel.spaceRef.current && e.evt.button !== 1) {
        const at = { x: (pointer.x - panX) / zoom, y: (pointer.y - panY) / zoom };
        elevSel.setMarquee({ start: at, end: at });
        return;
      }
      setIsPanning(true);
    }
  }, [selectedUnifiedObject, selectedOpeningKind, textPlacementArmed, elevSel, panX, panY, isMeasureActive, zoom]);

  const handleStageMouseMove = useCallback((e: Konva.KonvaEventObject<MouseEvent>) => {
    // Handle measure tool movement
    if (isMeasuring) {
      const stage = e.target.getStage();
      const pointer = stage?.getPointerPosition();
      if (pointer) {
        const pos = {
          x: (pointer.x - panX) / zoom,
          y: (pointer.y - panY) / zoom,
        };
        setMeasureEnd(pos);
      }
      return;
    }

    if (elevSel.marquee) {
      const pointer = e.target.getStage()?.getPointerPosition();
      if (pointer) {
        const end = { x: (pointer.x - panX) / zoom, y: (pointer.y - panY) / zoom };
        elevSel.setMarquee({ start: elevSel.marquee.start, end });
      }
      return;
    }

    if (!isPanning || !panStartRef.current) return;

    const stage = e.target.getStage();
    const pointer = stage?.getPointerPosition();
    if (pointer) {
      const dx = pointer.x - panStartRef.current.x;
      const dy = pointer.y - panStartRef.current.y;
      setPanX(panStartRef.current.panX + dx);
      setPanY(panStartRef.current.panY + dy);
    }
  }, [isPanning, isMeasuring, elevSel, panX, panY, zoom]);

  const handleStageMouseUp = useCallback((e: Konva.KonvaEventObject<MouseEvent>) => {
    // Finish measuring - keep measurement visible until tool is deactivated
    if (isMeasuring) {
      setIsMeasuring(false);
      return;
    }

    // A click on empty wall (not a pan, not a box) clears the selection and
    // closes the details panel with it; Shift keeps what is selected.
    const start = panStartRef.current;
    const pointer = e.target.getStage()?.getPointerPosition();
    const isClick = !!start && !!pointer && Math.hypot(pointer.x - start.x, pointer.y - start.y) < 4;
    if (elevSel.marquee && pointer) {
      if (!isClick) elevSel.finishMarquee({ x: (pointer.x - panX) / zoom, y: (pointer.y - panY) / zoom }, e.evt.shiftKey);
      else elevSel.setMarquee(null);
    }
    if (isClick) {
      if (!e.evt.shiftKey) elevSel.clear();
      useEditorUiStore.getState().setObjectDetailsId(null);
    }

    setIsPanning(false);
    panStartRef.current = null;
  }, [isMeasuring, elevSel, panX, panY, zoom]);

  const handleStageMouseLeave = useCallback(() => {
    setIsPanning(false);
    elevSel.setMarquee(null);
    panStartRef.current = null;
  }, [elevSel]);

  // Wheel as in the plan: pinch or Cmd zooms toward the pointer, a two-finger swipe pans (Carl 2026-10-27).
  const handleWheel = useCallback((e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = e.target.getStage();
    if (!stage) return;
    if (!(e.evt.ctrlKey || e.evt.metaKey)) {
      setPanX(panX - e.evt.deltaX);
      setPanY(panY - e.evt.deltaY);
      return;
    }
    stage.setPointersPositions(e.evt);
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const next = zoomAbout({ zoom, panX, panY }, pointer, wheelZoomFactor(e.evt), { min: 0.3, max: 3 });
    setZoom(next.zoom);
    setPanX(next.panX);
    setPanY(next.panY);
  }, [zoom, panX, panY]);

  // Touch handlers for swipe
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      setTouchStart({ x: e.touches[0].clientX, y: e.touches[0].clientY });
      setIsSwiping(false);
      setSwipeOffset(0);
    }
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!touchStart || e.touches.length !== 1) return;

    const deltaX = e.touches[0].clientX - touchStart.x;
    const deltaY = e.touches[0].clientY - touchStart.y;

    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 20) {
      setIsSwiping(true);
      setSwipeOffset(deltaX);
    }
  }, [touchStart]);

  const handleTouchEnd = useCallback(() => {
    if (isSwiping && Math.abs(swipeOffset) > 100) {
      if (swipeOffset > 0) {
        goToPreviousSegment();
      } else {
        goToNextSegment();
      }
    }
    setTouchStart(null);
    setIsSwiping(false);
    setSwipeOffset(0);
  }, [isSwiping, swipeOffset, goToPreviousSegment, goToNextSegment]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        goToPreviousSegment();
      } else if (e.key === 'ArrowRight') {
        goToNextSegment();
      } else if (e.key === 'Escape') {
        // The details panel closes first (it handles its own Escape), then the
        // placement tool, and only then the wall view itself.
        if (e.defaultPrevented || useEditorUiStore.getState().objectDetailsId) return;
        // An armed placement goes first: Escape puts the cursor back to normal.
        if (selectedUnifiedObject || selectedOpeningKind || textPlacementArmed || selectedElevOpeningId) {
          setSelectedUnifiedObject(null);
          setSelectedOpeningKind(null);
          setTextPlacementArmed(false);
          setSelectedElevOpeningId(null);
          return;
        }
        // A selected object only deselects (the other Escape handler does that);
        // the wall view closes on the next press.
        if (selectedObjectId || elevSel.multiIds.length) return;
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goToPreviousSegment, goToNextSegment, onClose, selectedUnifiedObject, selectedOpeningKind, textPlacementArmed, selectedElevOpeningId, selectedObjectId, elevSel.multiIds.length]);

  // Selection is per-wall — clear it when navigating to another segment.
  useEffect(() => {
    setSelectedElevOpeningId(null);
  }, [currentSegmentIndex]);

  // Calculate visualization data (segment-based)
  const visualization = useMemo(() => {
    if (!currentSegment) return null;

    const wallLengthMM = currentSegment.lengthMM;
    const wallHeightMM = currentSegment.wallHeightMM || 2400;

    // Handle case where segment is too small
    if (wallLengthMM <= 0) {
      return null;
    }

    // Calculate scale to fit in canvas
    const padding = 120;
    const availableWidth = dimensions.width - padding * 2;
    const availableHeight = dimensions.height - padding * 2;

    const scaleX = availableWidth / wallLengthMM;
    const scaleY = availableHeight / wallHeightMM;
    const effectiveScale = Math.min(scaleX, scaleY) * 0.75;

    const wallWidth = wallLengthMM * effectiveScale;
    const wallHeight = wallHeightMM * effectiveScale;
    const wallX = (dimensions.width - wallWidth) / 2;
    const wallY = (dimensions.height - wallHeight) / 2 + 20;

    return {
      wallX,
      wallY,
      wallWidth,
      wallHeight,
      wallLengthMM,
      wallHeightMM,
      effectiveScale,
      hasWall: currentSegment.hasWall,
      wall: currentSegment.wall,
      openings: currentSegment.openings,
    };
  }, [currentSegment, dimensions, pixelsPerMm]);
  // Where an object on this wall is drawn (stage units), for the instruction notes beside it.
  const elevationBoxOf = useCallback(
    (shape: FloorMapShape) => {
      if (!shape.wallRelative || !visualization.wall) return null;
      return wallRelativeToElevation(shape.wallRelative, visualization.wall, visualization.wallHeightMM, 0, visualization.effectiveScale, visualization.wallX, visualization.wallY);
    },
    [visualization],
  );

  // The wall's note points at its middle, the room's at the floor line below it.
  const elevationSurfaces = useMemo(() => {
    const v = visualization;
    if (!v.wall) return [];
    const midX = v.wallX + v.wallWidth / 2;
    return [
      { shape: v.wall, at: { x: midX, y: v.wallY + v.wallHeight / 2 } },
      { shape: room, at: { x: midX, y: v.wallY + v.wallHeight } },
    ];
  }, [visualization, room]);

  // Chains along the objects (Jossi's AA: 13 · 800 · 13 · 600 …), floor row and hung row.
  const chains = useMemo(
    () =>
      visualization?.wall
        ? objectChains(
            segmentObjects.flatMap((obj) =>
              obj.wallRelative
                ? [{
                    leftMM: obj.wallRelative.distanceFromWallStart,
                    widthMM: obj.wallRelative.width,
                    heightMM: obj.wallRelative.height,
                    bottomMM: obj.wallRelative.elevationBottom,
                  }]
                : []
            ),
            visualization.wallLengthMM
          )
        : [],
    [segmentObjects, visualization]
  );
  const hasFloorChain = chains.some((c) => c.row === 'floor');
  // Metric chains read like Jossi's: bare millimetres. Imperial keeps its unit.
  const chainDim = (mm: number) => (ms.system === 'metric' ? Math.round(mm).toLocaleString('sv-SE') : formatDim(mm));

  // P2: material pattern on the wall face (kakel/klinker → tile grid, sten →
  // large format, betong → speckle) resolved from the wall's surface
  // instruction. Tiles are authored at 1 px = 10 mm, hence the ×10 scale.
  const [, bumpPatternTick] = useState(0);
  useEffect(() => onPatternLoad(() => bumpPatternTick((n) => n + 1)), []);
  const wallPatternId = showSurfacePatterns && visualization?.wall
    ? resolveWallPattern(visualization.wall.material, visualization.wall.treatment)
    : null;
  const wallPatternImg = wallPatternId ? getPatternImage(wallPatternId) : null;

  /**
   * Handle drag end for wall-attached objects in elevation view.
   * Converts the new screen position back to wall-relative coordinates
   * and syncs with the floor plan.
   */
  /**
   * Snap a dragged object the way the plan does. Along the wall: its ends meet
   * the next unit's edge or the corner face (`snapAlongWall`, in the object's
   * own wall, so a run of walls and a wall walked backwards both work). Up and
   * down: floor, worktop (900), the underside of wall units (1 400), the
   * ceiling, and the neighbours' top and bottom edges. Returns the box's
   * snapped top-left (px) and the guide lines to draw.
   */
  const snapElevationDrag = useCallback(
    (obj: FloorMapShape, x: number, y: number, w: number, h: number) => {
      const viz = visualization;
      const seg = currentSegment;
      const none = { x, y, lines: null };
      if (!viz || !seg || !obj.wallRelative) return none;
      const scale = viz.effectiveScale;
      const threshold = ELEVATION_SNAP_PX;
      const xs: number[] = [];
      const ys: { y: number; label: string | null }[] = [];
      const floorY = viz.wallY + viz.wallHeight;
      const shapesNow = useFloorMapStore.getState().shapes;

      // Along the wall, in the host wall's millimetres.
      const viewLeftMm = (x - viz.wallX) / scale;
      const target = hostAt(viewLeftMm, obj.wallRelative.width, obj.wallRelative.depth ?? 0);
      const stored = shapesNow.find((sh) => sh.id === obj.id)?.wallRelative;
      let nx = x;
      if (target && stored) {
        const bottomMm = Math.max(0, (floorY - (y + h)) / scale);
        const rel = { ...stored, wallId: target.wall.id, distanceFromWallStart: target.distanceFromWallStart, elevationBottom: bottomMm };
        const snappedStart = snapAlongWall(obj.id, rel, shapesNow, threshold / scale);
        const delta = snappedStart - target.distanceFromWallStart;
        if (Math.abs(delta) > 0.5) {
          const c = target.wall.coordinates as LineCoordinates;
          const wallDir = { x: c.x2 - c.x1, y: c.y2 - c.y1 };
          const edgeDir = { x: seg.edge.end.x - seg.edge.start.x, y: seg.edge.end.y - seg.edge.start.y };
          const dir = wallDir.x * edgeDir.x + wallDir.y * edgeDir.y >= 0 ? 1 : -1;
          nx = x + delta * dir * scale;
          // Mark the edge that caught something: a neighbour or the frame.
          const others = segmentObjects.filter((o) => o.id !== obj.id && o.wallRelative && o.type !== 'text');
          const edgesPx = [viz.wallX, viz.wallX + viz.wallWidth];
          for (const o of others) {
            const p = wallRelativeToElevation(o.wallRelative!, viz.wall!, viz.wallHeightMM, 0, scale, viz.wallX, viz.wallY);
            if (p) edgesPx.push(p.x, p.x + p.width);
          }
          for (const ex of [nx, nx + w]) if (edgesPx.some((e) => Math.abs(e - ex) < 1.5)) xs.push(ex);
          // Caught on a corner's wall face (inside the frame): mark the end nearest the corner.
          if (!xs.length) xs.push(nx - viz.wallX < viz.wallX + viz.wallWidth - (nx + w) ? nx : nx + w);
        }
      }

      // Up and down, in px on the view.
      const mmY = (mm: number) => floorY - mm * scale;
      const bottomTargets: { y: number; label: string | null }[] = [
        { y: floorY, label: null },
        { y: mmY(900), label: '900' },
        { y: mmY(1400), label: '1 400' },
      ];
      const topTargets: { y: number; label: string | null }[] = [{ y: viz.wallY, label: null }];
      for (const o of segmentObjects) {
        if (o.id === obj.id || !o.wallRelative || o.type === 'text') continue;
        const p = wallRelativeToElevation(o.wallRelative, viz.wall!, viz.wallHeightMM, 0, scale, viz.wallX, viz.wallY);
        if (!p) continue;
        bottomTargets.push({ y: p.y, label: null }, { y: p.y + p.height, label: null });
        topTargets.push({ y: p.y, label: null }, { y: p.y + p.height, label: null });
      }
      let ny = y;
      let best = threshold;
      let hit: { y: number; label: string | null } | null = null;
      for (const tgt of bottomTargets) {
        const d = Math.abs(y + h - tgt.y);
        if (d < best) {
          best = d;
          ny = tgt.y - h;
          hit = tgt;
        }
      }
      for (const tgt of topTargets) {
        const d = Math.abs(y - tgt.y);
        if (d < best) {
          best = d;
          ny = tgt.y;
          hit = tgt;
        }
      }
      // The floor is where things stand anyway: no line for it.
      if (hit && hit.y !== floorY) ys.push(hit);
      return { x: nx, y: ny, lines: xs.length || ys.length ? { xs, ys } : null };
    },
    [visualization, currentSegment, hostAt, segmentObjects]
  );

  const handleObjectDragEnd = useCallback((
    obj: FloorMapShape,
    e: Konva.KonvaEventObject<DragEvent>
  ) => {
    if (!visualization?.wall || !obj.wallRelative) {
      setDraggingObjectId(null);
      setDragPosition(null);
      return;
    }

    const node = e.target;
    const newX = node.x();
    const newY = node.y();

    // Use original object dimensions (in mm) scaled to screen pixels
    const objWidthPixels = obj.wallRelative.width * visualization.effectiveScale;
    const objHeightPixels = obj.wallRelative.height * visualization.effectiveScale;

    // Convert screen position back to wall-relative mm
    const newWallRelative = elevationToWallRelative(
      newX,
      newY,
      objWidthPixels,
      objHeightPixels,
      visualization.wall,
      visualization.wallHeightMM,
      visualization.effectiveScale,
      visualization.wallX,
      visualization.wallY
    );

    const stored = useFloorMapStore.getState().shapes.find((s) => s.id === obj.id);
    const target = newWallRelative && stored?.wallRelative
      ? hostAt(newWallRelative.distanceFromWallStart ?? 0, obj.wallRelative.width, obj.wallRelative.depth)
      : null;
    if (newWallRelative && stored?.wallRelative && target) {
      // The view runs along the room edge; store the position on the wall the
      // object now stands against, in that wall's own direction. Keep the
      // offset unless the object moved to another wall of the run.
      const wallRelative: WallRelativePosition = {
        ...stored.wallRelative,
        wallId: target.wall.id,
        distanceFromWallStart: Math.max(0, target.distanceFromWallStart),
        perpendicularOffset:
          target.wall.id === stored.wallRelative.wallId ? stored.wallRelative.perpendicularOffset : target.perpendicularOffset,
        elevationBottom: Math.max(0, newWallRelative.elevationBottom ?? 0),
      };
      // An oven let go over a tall unit (a microwave over a wall cabinet) goes into it.
      const into = fitIntoHousing(stored.metadata?.unifiedObjectId as string | undefined, wallRelative, useFloorMapStore.getState().shapes, obj.id);
      if (into) {
        wallRelative.distanceFromWallStart = into.distanceFromWallStart;
        wallRelative.elevationBottom = into.elevationBottom;
      }
      const derived = isUnifiedObjectShape(stored) ? worldFromWallRelative(wallRelative, target.wall) : null;
      if (derived) {
        // Library objects render in the plan from their placement: move it too.
        updateShape(obj.id, {
          wallRelative,
          rotation: derived.rotation,
          coordinates: { points: [derived.center, { x: derived.center.x + 1, y: derived.center.y + 1 }] },
          metadata: { ...stored.metadata, placementX: derived.center.x, placementY: derived.center.y, rotation: derived.rotation },
        });
      } else {
        updateShapeWallRelative(obj.id, wallRelative);
      }
    }

    isDraggingObjectRef.current = false;
    setDraggingObjectId(null);
    setDragPosition(null);
    setDragSnapLines(null);
  }, [visualization, updateShapeWallRelative, updateShape, hostAt]);

  /**
   * Handle selecting a unified object from the library
   */
  // No toast: the chip over the wall already says "Underskåp · Klicka på väggen för att placera"
  // (blind review 22 okt: the same words twice, one above the other).
  const handleSelectUnifiedObject = useCallback((definition: UnifiedObjectDefinition) => {
    setSelectedUnifiedObject(definition);
    setObjectLibraryOpen(false);
  }, []);

  /**
   * Handle click on canvas to place object
   */
  const handleCanvasClick = useCallback((e: Konva.KonvaEventObject<MouseEvent>) => {
    // Only handle placement if an object is selected (legacy or unified)
    const hasPlacement =
      selectedUnifiedObject || selectedOpeningKind || textPlacementArmed;
    if (!hasPlacement || !visualization?.wall || !currentSegment?.hasWall) return;

    // Get the click position relative to stage
    const stage = e.target.getStage();
    if (!stage) return;

    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    // Convert to unscaled coordinates
    const x = (pointer.x - panX) / zoom;
    const y = (pointer.y - panY) / zoom;

    // v2: place a wall-anchored text annotation (sticky-note style).
    if (textPlacementArmed) {
      const wall = visualization.wall;
      const scale = visualization.effectiveScale;
      const notrWpx = 700 * scale;
      const notrHpx = 250 * scale;
      const wr = elevationToWallRelative(
        x - notrWpx / 2,
        y - notrHpx / 2,
        notrWpx,
        notrHpx,
        wall,
        visualization.wallHeightMM,
        scale,
        visualization.wallX,
        visualization.wallY
      );
      if (!wr || typeof wr.distanceFromWallStart !== 'number') return;
      const noteHost = hostAt(wr.distanceFromWallStart, 700, 10);
      if (!noteHost) return;
      const wc = noteHost.wall.coordinates as { x1: number; y1: number };
      const newId = crypto.randomUUID();
      addShape({
        id: newId,
        type: 'text',
        planId: currentPlanId || room?.planId,
        shapeViewMode: 'elevation',
        text: '',
        name: t('elevation.noteName', 'Anteckning'),
        color: '#fef9c3',
        coordinates: { x: wc.x1, y: wc.y1 },
        wallRelative: {
          wallId: noteHost.wall.id,
          distanceFromWallStart: Math.max(0, noteHost.distanceFromWallStart),
          perpendicularOffset: noteHost.perpendicularOffset,
          elevationBottom: Math.max(0, wr.elevationBottom ?? 1200),
          width: 700,
          height: 250,
          depth: 10,
        },
        metadata: { placedInElevation: true },
      } as FloorMapShape);
      setTextPlacementArmed(false);
      setTextEditShapeId(newId);
      setTextDraft('');
      return;
    }

    // v2: place an opening on the hosted wall at the clicked position.
    // The view renders along the ROOM EDGE (screen-left = edge.start) while
    // opening.positionOnWall runs along the WALL's own direction — these can
    // be anti-parallel, so go via a world point: click fraction along the
    // edge → world → project onto the wall frame.
    if (selectedOpeningKind) {
      const wall = visualization.wall;
      const edge = currentSegment.edge;
      const frame = wallFrame(wall);
      if (!frame || visualization.wallWidth <= 0) return;
      const f = Math.max(0, Math.min(1, (x - visualization.wallX) / visualization.wallWidth));
      const worldPoint = {
        x: edge.start.x + (edge.end.x - edge.start.x) * f,
        y: edge.start.y + (edge.end.y - edge.start.y) * f,
      };
      // In a run of several walls the door goes into the one under the click.
      const runWalls = currentSegment.walls?.length ? currentSegment.walls : [wall];
      const hit = runWalls
        .map((w) => ({ w, f: wallFrame(w) }))
        .map(({ w, f }) => ({ w, p: f ? projectOntoWall(worldPoint, f) : null }))
        .filter((h): h is { w: FloorMapShape; p: { t: number; distance: number } } => h.p !== null)
        .sort((a, b) => a.p.distance - b.p.distance)[0];
      const { t } = hit?.p ?? projectOntoWall(worldPoint, frame);
      execute('opening.add', { wallId: hit?.w.id ?? wall.id, t, kind: selectedOpeningKind });
      return;
    }

    // Handle unified object placement
    if (selectedUnifiedObject) {
      const objWidth = selectedUnifiedObject.dimensions.width;
      const objHeight = selectedUnifiedObject.dimensions.height;
      const defaultElevation = selectedUnifiedObject.wallBehavior.defaultElevationMM;

      // The click is the object's centre. It stands wholly on the wall the view
      // shows (F215: a B600 hung past a 1,56 m wall), at a height the room offers.
      const scale = visualization.effectiveScale;
      const viewLength = visualization.wallLengthMM;
      const viewLeft = keepInView((x - visualization.wallX) / scale - objWidth / 2, objWidth, viewLength);
      const floorY = visualization.wallY + visualization.wallHeight;
      const reachMm = Math.max(150, ELEVATION_CLICK_REACH_PX / (scale * zoom));
      const bottom = settleBottom((floorY - y) / scale - objHeight / 2, [0, 900, 1400, defaultElevation], reachMm);
      const objDepth = selectedUnifiedObject.dimensions.depth;
      const at = (left: number): WallRelativePosition | null => {
        const target = hostAt(left, objWidth, objDepth);
        if (!target) return null;
        return {
          wallId: target.wall.id,
          distanceFromWallStart: Math.max(0, target.distanceFromWallStart),
          perpendicularOffset: target.perpendicularOffset,
          elevationBottom: bottom,
          width: objWidth,
          height: objHeight,
          depth: objDepth,
        };
      };
      const clicked = at(viewLeft);
      if (!clicked) return;
      const shapesNow = useFloorMapStore.getState().shapes;
      // An oven clicked onto a tall unit (a microwave onto a wall cabinet) goes into it, as in the plan.
      const into = fitIntoHousing(selectedUnifiedObject.id, clicked, shapesNow);
      let placedRelative: WallRelativePosition = clicked;
      // A cabinet hung over a loose oven or microwave takes it in (buildPullInPatches): no snap away from it.
      const overLooseAppliance = shapesNow.some((s) => {
        const r = s.wallRelative;
        if (!r || r.wallId !== clicked.wallId || s.metadata?.host || !isBuiltInDef(getObjectDef(s))) return false;
        return Math.abs(r.distanceFromWallStart + r.width / 2 - (clicked.distanceFromWallStart + clicked.width / 2)) < clicked.width / 2;
      });
      if (into) {
        placedRelative = { ...clicked, distanceFromWallStart: into.distanceFromWallStart, elevationBottom: into.elevationBottom };
      } else if (!overLooseAppliance) {
        // Flush against the corner or the next unit, as a drop in the plan is, and still on this wall.
        const delta = snapAlongWall('', clicked, shapesNow, reachMm) - clicked.distanceFromWallStart;
        if (Math.abs(delta) > 0.5) {
          const c = shapesNow.find((s) => s.id === clicked.wallId)?.coordinates as LineCoordinates | undefined;
          const edge = currentSegment.edge;
          const dir = c && (c.x2 - c.x1) * (edge.end.x - edge.start.x) + (c.y2 - c.y1) * (edge.end.y - edge.start.y) < 0 ? -1 : 1;
          placedRelative = at(keepInView(viewLeft + delta * dir, objWidth, viewLength)) ?? clicked;
        }
        // A full wall has no room for it: say so instead of laying it over the dishwasher (blind review 22 okt).
        const inTheWay = wallNeighbours('', placedRelative, shapesNow).some(
          (n) =>
            Math.min(n.distanceFromWallStart + n.width, placedRelative.distanceFromWallStart + objWidth) -
              Math.max(n.distanceFromWallStart, placedRelative.distanceFromWallStart) > 1
        );
        if (inTheWay) {
          toast.error(t('elevationRow.noRoom', 'Det finns ingen plats för {{w}} cm här: något står redan där. Välj en smalare bredd eller flytta det som står i vägen.', { w: objWidth / 10 }));
          return;
        }
      }
      const hostWall = shapesNow.find((s) => s.id === placedRelative.wallId) ?? visualization.wall;
      // Stand it where it hangs, so the plan and 3D show it there at once.
      const placed = worldFromWallRelative(placedRelative, hostWall) ?? {
        center: { x: (hostWall.coordinates as LineCoordinates).x1, y: (hostWall.coordinates as LineCoordinates).y1 },
        rotation: 0,
      };

      // Create the new shape with unified object metadata
      const newId = crypto.randomUUID();
      const newShape: FloorMapShape = {
        id: newId,
        type: 'freehand', // Using freehand type like floor plan
        planId: currentPlanId || room?.planId,
        coordinates: {
          points: [placed.center, { x: placed.center.x + 1, y: placed.center.y + 1 }],
        },
        rotation: placed.rotation,
        strokeColor: '#374151',
        color: 'transparent',
        strokeWidth: 2,
        name: selectedUnifiedObject.name,
        objectCategory: selectedUnifiedObject.category,
        dimensions3D: {
          width: objWidth,
          height: objHeight,
          depth: selectedUnifiedObject.dimensions.depth,
        },
        wallRelative: placedRelative,
        metadata: {
          isUnifiedObject: true,
          unifiedObjectId: selectedUnifiedObject.id,
          placedInElevation: true,
          placementX: placed.center.x,
          placementY: placed.center.y,
          scale: 1,
          rotation: placed.rotation,
          elevationHeight: objHeight,
          elevationBottom: placedRelative.elevationBottom,
          depth: selectedUnifiedObject.dimensions.depth,
        },
      };

      if (room?.roomId) newShape.roomId = room.roomId;
      addShape(newShape);

      // E3 mirroring: a wall-view placement in a linked room becomes that
      // room's list entry (visible in Rumsdetaljer, the task card and the
      // shared worker instructions — all read the same room_items record).
      const planForLink = currentPlanId || room?.planId;
      if (room?.roomId && projectId && planForLink && isMirroredCategory(selectedUnifiedObject.category)) {
        createRoomItemForPlacedShape(
          planForLink,
          useFloorMapStore.getState().shapes,
          projectId,
          room.roomId,
          newShape,
          selectedUnifiedObject.category
        )
          .then(() => toast.success(t('roomItems.addedFromPlan', 'Tillagt i rummets objektlista')))
          .catch((err) => console.error('Failed to mirror wall-view object into room items:', err));
      }
      return;
    }
  }, [selectedUnifiedObject, selectedOpeningKind, textPlacementArmed, visualization, currentSegment, zoom, panX, panY, addShape, currentPlanId, room, projectId, t, hostAt]);

  // Quick comment handlers (PROTOTYPE)
  const handleObjectRightClick = useCallback((
    e: Konva.KonvaEventObject<PointerEvent>,
    objectId: string,
    screenX: number,
    screenY: number
  ) => {
    e.evt.preventDefault();
    setShowContextMenu({ x: screenX, y: screenY, objectId });
  }, []);

  // Open comments popover for an object
  const handleOpenComments = useCallback((objectId: string, screenX?: number, screenY?: number) => {
    // Use provided position or context menu position or default
    const x = screenX ?? showContextMenu?.x ?? 200;
    const y = screenY ?? showContextMenu?.y ?? 200;
    setActiveComment({ objectId, position: { x, y } });
    setShowContextMenu(null);
  }, [showContextMenu]);

  // Close comments popover
  const handleCloseComments = useCallback(() => {
    setActiveComment(null);
  }, []);

  // Handle comment count change from popover
  const handleCommentCountChange = useCallback((objectId: string, count: number) => {
    setCommentCounts(prev => ({ ...prev, [objectId]: count }));
  }, []);

  // Handle resolved state change from popover
  const handleResolvedChange = useCallback((objectId: string, isResolved: boolean) => {
    setResolvedStatus(prev => ({ ...prev, [objectId]: isResolved }));
  }, []);

  // Close context menu when clicking elsewhere
  useEffect(() => {
    const handleClickOutside = () => {
      setShowContextMenu(null);
    };
    if (showContextMenu) {
      window.addEventListener('click', handleClickOutside);
      return () => window.removeEventListener('click', handleClickOutside);
    }
  }, [showContextMenu]);

  // The top bar's Plan · Vägg · 3D leaves for the room and wall shown here.
  const lookingWallId = currentSegment?.wall?.id;
  useEffect(() => {
    if (embedded) return;
    useEditorUiStore.getState().setWallViewLooking({ roomShapeId: room?.id, wallId: lookingWallId });
  }, [embedded, room?.id, lookingWallId]);
  useEffect(() => (embedded ? undefined : () => useEditorUiStore.getState().setWallViewLooking(null)), [embedded]);

  if (segmentData.length === 0) {
    return (
      <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center">
        <div className="bg-white rounded-lg p-6 max-w-md text-center">
          <Home className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">
            {t('roomElevation.invalidRoom', 'Invalid room')}
          </h3>
          <p className="text-gray-600 mb-4">
            {t('roomElevation.roomNeedsPoints', 'The room needs at least 3 points to show elevation view.')}
          </p>
          <Button onClick={onClose}>
            {t('common.close', 'Close')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      // Below the planner's top bar, so Visa and Plan · Vägg · 3D are the same ones as on the plan (avskalning 31 okt).
      // z as the bar: above the demo banner (z-[59]), which the wall view always covered.
      className={embedded ? "absolute inset-0 bg-gray-100 z-10 flex flex-col" : "fixed inset-x-0 bottom-0 top-14 bg-gray-900 z-[60] flex flex-col"}
      data-elevation-objects={segmentObjects.length}
      data-wall-direction={currentSegment?.direction}
    >
      {/* Header */}
      <div className="bg-white border-b shadow-sm px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {/* Breadcrumb: ← Planritning · Rum · Vägg n/N */}
          {!embedded && (
            <>
              <Button variant="ghost" size="sm" onClick={onClose} className="gap-1.5 text-gray-600">
                <ArrowLeft className="h-4 w-4" />
                {t('roomElevation.backToFloorPlan', 'Planritning')}
              </Button>
              <span className="text-gray-300">·</span>
            </>
          )}
          <div className="flex items-center gap-2">
            {/* Room color indicator */}
            {room?.color && (
              <div
                className="w-4 h-4 rounded-full border-2 border-white shadow-sm"
                style={{ backgroundColor: room.color.replace(/[\d.]+\)$/, '0.8)') }}
              />
            )}
            <div>
              <h2 className="font-semibold text-lg leading-tight">
                {room?.name || t('roomElevation.room', 'Room')}
              </h2>
              <p className="text-sm text-gray-500">
                {t('roomElevation.wallCounter', 'Vägg {{n}} av {{total}}', {
                  n: currentSegmentIndex + 1,
                  total: segmentData.length,
                })}
                {/* A phone swipes between walls; on a computer a swipe moves the view, as in the plan (Cowork F606). */}
                {!embedded && (
                  <>
                    {' · '}
                    {isPhone
                      ? t('roomElevation.swipeHint', 'Swipe or use arrows to navigate walls')
                      : t('roomElevation.navigateHint', 'Arrows change wall · swipe moves the view, pinch zooms, Space + drag pans')}
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Segment selector dropdown */}
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="gap-2">
                {currentSegment?.label || t('roomElevation.wall', 'Wall')}
                <span className="opacity-80">
                  {getDirectionIcon(currentSegment?.direction || 'north')}
                </span>
                <ChevronDown className="h-4 w-4 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" className="min-w-[180px] z-[250]">
              {segmentData.map((seg, index) => (
                <DropdownMenuItem
                  key={seg.segmentIndex}
                  onSelect={() => goToSegment(index)}
                  className="flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className={index === currentSegmentIndex ? 'font-semibold' : ''}>
                      {seg.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-muted-foreground text-sm">
                    {getDirectionIcon(seg.direction)}
                    {!seg.hasWall && (
                      <span className="w-2 h-2 bg-orange-500 rounded-full ml-1" />
                    )}
                  </div>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {currentSegment && !currentSegment.hasWall && (
            <Badge variant="outline" className="text-orange-600 border-orange-600 text-xs">
              {t('roomElevation.noWall', 'Ingen vägg')}
            </Badge>
          )}
        </div>

        {/* Zoom controls (v2: measure lives in the left rail instead) */}
        <div className="flex items-center gap-1">
          {/* Whether the change is kept, said here too: the plan's word beside the zoom, or the demo's
              "only in this browser" (the demo banner is under the wall view). Blind review 4 nov. */}
          {!embedded && !viewOnly && (isDemo
            ? <span className="mr-2 whitespace-nowrap text-xs text-gray-500" data-testid="elevation-demo-kept">{t('demo.banner.browserOnly', 'Finns bara i den här webbläsaren tills du sparar')}</span>
            : <span className="mr-2"><SaveStatus /></span>)}
          {!viewOnly && <SnapToggle className="mr-1 shadow-none" side="bottom" />}
          <Button variant="ghost" size="icon" onClick={handleZoomOut}>
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="text-sm text-gray-600 w-12 text-center">{Math.round(zoom * 100)}%</span>
          <Button variant="ghost" size="icon" onClick={handleZoomIn}>
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={resetView}>
            <RotateCcw className="h-4 w-4" />
          </Button>
        </div>
      </div>


      {/* Main content area with canvas and optional details panel */}
      <div className="flex-1 flex overflow-hidden">
        {/* The import's review dock: a column of its own at the left, so the wall stays centred beside it
            (import-review-dock-one-diff-at-a-time). The wall's own question while it is open, else the
            sheet's next view. */}
        {currentSegment?.wall && !viewOnly && (
          <ElevationImportDialog
            open={elevationImportOpen}
            onClose={() => {
              setElevationImportOpen(false);
              setPreloadedSheet(null);
            }}
            preloaded={preloadedSheet}
            wall={currentSegment.wall}
            side={viewedSide}
            wallLengthMm={currentSegment.edge.lengthPixels / pixelsPerMm}
            hostAt={hostAt}
            planId={currentPlanId || room?.planId}
            roomId={room?.roomId}
            standingOnWall={segmentObjects.filter((o) => (o.wallRelative?.elevationBottom ?? 0) < 300 && o.type !== 'text').length}
            singleWall={(currentSegment.walls?.length ?? 1) <= 1}
          />
        )}
        {!elevationImportOpen && !viewOnly && <WallViewsDock inline />}
        {/* Canvas container */}
        <div
          ref={containerRef}
          className="relative min-w-0 flex-1 overflow-hidden"
          style={{ cursor: isMeasureActive ? 'crosshair' : 'default' }}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
        <RoomMiniPlan
          // Clear of the wall bar (bottom 80 px) and of the next-wall arrow.
          className="absolute bottom-[92px] right-[76px] z-20"
          room={(room?.coordinates as PolygonCoordinates | undefined)?.points ?? []}
          neighbours={miniPlanNeighbours}
          pages={segmentData.map((seg) => ({ start: seg.edge.start, end: seg.edge.end, label: seg.label, hasWall: seg.hasWall }))}
          current={currentSegmentIndex}
          onSelect={goToSegment}
          onRoom={(roomShapeId, at) => {
            const ui = useEditorUiStore.getState();
            // Panels about the room you left close with it.
            ui.setWallDetailsId(null);
            ui.setObjectDetailsId(null);
            ui.setElevationRequest({ roomShapeId, facing: { direction: currentSegment?.direction ?? '', at } });
          }}
        />
        {/* v2 shell: compact left tool rail — Välj / Objekt / Mät, same look
            as the floor-plan rail. (Öppning/Text kräver elevation-stöd som
            inte finns än — läggs till med elevation-pariteten.) */}
        {!viewOnly && (
          <div
            className="absolute left-3 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-1 rounded-xl border bg-white p-1.5 shadow-lg"
            data-testid="elevation-v2-rail"
          >
            <button
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-lg transition-colors',
                !selectedUnifiedObject && !selectedOpeningKind && !isMeasureActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
              )}
              title={t('floormap.tools.select', 'Välj')}
              onClick={() => {
                setSelectedUnifiedObject(null);
                setSelectedOpeningKind(null);
                setTextPlacementArmed(false);
                if (isMeasureActive) toggleMeasureTool();
              }}
            >
              <MousePointer2 className="h-5 w-5" />
            </button>
            <Popover open={openingMenuOpen} onOpenChange={setOpeningMenuOpen}>
              <PopoverTrigger asChild>
                <button
                  className={cn(
                    'flex h-10 w-10 items-center justify-center rounded-lg transition-colors',
                    selectedOpeningKind
                      ? 'bg-primary text-primary-foreground'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  )}
                  title={t('floormap.tools.opening', 'Öppning')}
                  data-testid="elevation-tool-opening"
                >
                  <DoorOpen className="h-5 w-5" />
                </button>
              </PopoverTrigger>
              <PopoverContent side="right" align="start" className="ml-2 w-40 p-1 z-[250]">
                {([
                  ['door', t('floormap.tools.door', 'Dörr')],
                  ['window', t('floormap.tools.window', 'Fönster')],
                  ['sliding', t('floormap.tools.slidingDoor', 'Skjutdörr')],
                  ['passage', t('floormap.tools.passage', 'Passage')],
                ] as Array<[OpeningKind, string]>).map(([kind, label]) => (
                  <button
                    key={kind}
                    className={cn(
                      'flex w-full items-center rounded-md px-2 py-1.5 text-sm transition-colors',
                      selectedOpeningKind === kind ? 'bg-primary/10 text-primary' : 'hover:bg-gray-100'
                    )}
                    onClick={() => {
                      setSelectedOpeningKind(kind);
                      setSelectedUnifiedObject(null);
                      setOpeningMenuOpen(false);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </PopoverContent>
            </Popover>
            <Popover open={objectLibraryOpen} onOpenChange={setObjectLibraryOpen}>
              <PopoverTrigger asChild>
                <button
                  className={cn(
                    'flex h-10 w-10 items-center justify-center rounded-lg transition-colors',
                    selectedUnifiedObject
                      ? 'bg-primary text-primary-foreground'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  )}
                  title={t('floormap.tools.objects', 'Objekt')}
                >
                  <Blocks className="h-5 w-5" />
                </button>
              </PopoverTrigger>
              <PopoverContent side="right" align="start" className="ml-2 h-96 w-72 p-0 z-[250]">
                <ObjectLibraryPanel
                  onSelectObject={(def) => {
                    handleSelectUnifiedObject(def);
                    setObjectLibraryOpen(false);
                  }}
                  selectedObjectId={selectedUnifiedObject?.id}
                  viewMode="elevation"
                />
              </PopoverContent>
            </Popover>
            <button
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-lg transition-colors',
                isMeasureActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
              )}
              title={t('floormap.measureDistance', 'Mät avstånd')}
              onClick={toggleMeasureTool}
            >
              <Ruler className="h-5 w-5" />
            </button>
            <ChainToggle
              on={showChains}
              hasUnits={chains.length > 0}
              onToggle={() => setShowChains((v) => !v)}
              onNoUnits={() => setObjectLibraryOpen(true)}
            />
            <button
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-lg transition-colors',
                textPlacementArmed
                  ? 'bg-primary text-primary-foreground'
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
              )}
              title={t('floormap.tools.text', 'Text')}
              data-testid="elevation-tool-text"
              onClick={() => {
                setTextPlacementArmed((v) => !v);
                setSelectedUnifiedObject(null);
                setSelectedOpeningKind(null);
              }}
            >
              <span className="text-lg font-serif leading-none">T</span>
            </button>
            {/* Ångra and Gör om in the history the plan shares, as on the plan's rail (blind review 4 nov:
                a cabinet deleted here had no visible way back). */}
            <div className="my-0.5 h-px w-8 bg-gray-200" />
            <button
              className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
              title={`${t('floormap.undo', 'Ångra')} (⌘Z)`}
              aria-label={t('floormap.undo', 'Ångra')}
              data-testid="elevation-undo"
              onClick={() => historyUndo()}
            >
              <Undo2 className={cn('h-5 w-5', !historyCanUndoNow && 'opacity-30')} />
            </button>
            <button
              className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
              title={`${t('floormap.redo', 'Gör om')} (⇧⌘Z)`}
              aria-label={t('floormap.redo', 'Gör om')}
              data-testid="elevation-redo"
              onClick={() => historyRedo()}
            >
              <Redo2 className={cn('h-5 w-5', !historyCanRedoNow && 'opacity-30')} />
            </button>
          </div>
        )}

        {/* v2: floating hint while a placement is armed */}
        {(selectedUnifiedObject || selectedOpeningKind || textPlacementArmed) && (
          <div className="absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full border bg-white px-3 py-1.5 text-xs text-gray-700 shadow-md">
            {selectedUnifiedObject?.name
              ? `${t(selectedUnifiedObject.nameKey, selectedUnifiedObject.name)} · `
              : selectedOpeningKind
                ? `${t(`floormap.openingKind.${selectedOpeningKind}`, selectedOpeningKind === 'door' ? 'Dörr' : selectedOpeningKind === 'window' ? 'Fönster' : selectedOpeningKind === 'sliding' ? 'Skjutdörr' : 'Passage')} · `
                : textPlacementArmed
                  ? `${t('elevation.noteName', 'Anteckning')} · `
                  : ''}
            {t('elevation.clickToPlace', 'Klicka på väggen för att placera')} ·{' '}
            <kbd className="rounded bg-gray-100 px-1 py-0.5 text-[10px]">Esc</kbd>{' '}
            {t('elevation.toDeselect', 'avbryt')}
          </div>
        )}

        {/* v2: inline editor for a wall-anchored text note */}
        {textEditShapeId && (
          <div className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border bg-white p-2 shadow-lg">
            <input
              autoFocus
              type="text"
              className="h-8 w-72 rounded-md border px-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder={t('elevation.notePlaceholder', 'Skriv anteckningen…')}
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  const trimmed = textDraft.trim();
                  if (trimmed) {
                    updateShape(textEditShapeId, { text: trimmed });
                    handleSave();
                  } else {
                    // Empty note = never meant to be — remove it
                    deleteShape(textEditShapeId);
                  }
                  setTextEditShapeId(null);
                }
                if (e.key === 'Escape') {
                  const existing = shapes.find((s) => s.id === textEditShapeId);
                  if (existing && !existing.text) deleteShape(textEditShapeId);
                  setTextEditShapeId(null);
                }
              }}
            />
            <span className="text-[10px] text-gray-400">
              Enter {t('common.save', 'spara')} · Esc {t('common.cancel', 'avbryt')}
            </span>
          </div>
        )}

        {/* The selected unit's row: module widths and its details (F215). */}
        {selectedObjectId && !draggingObjectId && !selectedElevOpeningId && !textEditShapeId &&
          !(selectedUnifiedObject || selectedOpeningKind || textPlacementArmed) &&
          objectDetailsOpenId !== selectedObjectId && (() => {
            const obj = segmentObjects.find((o) => o.id === selectedObjectId && o.type !== 'text' && o.wallRelative);
            const stored = obj ? shapes.find((s) => s.id === obj.id) : undefined;
            return stored ? <ElevationObjectRow shape={stored} disabled={viewOnly} onDelete={removeSelectedObject} /> : null;
          })()}

        {/* v2: editing chip for the selected opening — width, flip, delete */}
        {selectedElevOpeningId && (() => {
          const op = shapes.find((s) => s.id === selectedElevOpeningId && s.type === 'opening');
          if (!op) return null;
          const widthMM = (op.metadata?.widthMM as number) ?? 900;
          return (
            <div className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border bg-white p-1.5 shadow-lg">
              <span className="pl-1 text-xs text-gray-500">
                {t(`floormap.openingKind.${op.openingKind}`, op.openingKind ?? '')}
              </span>
              <input
                key={`${op.id}-${widthMM}`}
                type="number"
                className="h-7 w-16 rounded-md border px-1.5 text-right text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                defaultValue={widthMM}
                min={300}
                step={10}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                }}
                onBlur={(e) => {
                  const v = parseInt(e.target.value, 10);
                  if (Number.isFinite(v) && v > 0 && v !== widthMM) {
                    execute('opening.setWidth', { id: op.id, widthMM: v });
                  }
                }}
              />
              <span className="text-xs text-gray-400">mm</span>
              <button
                className="flex h-7 w-7 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100"
                title={t('floormap.selection.flipOpening', 'Vänd öppning')}
                onClick={() => execute('opening.flip', { id: op.id })}
              >
                ⇄
              </button>
              <button
                className="flex h-7 w-7 items-center justify-center rounded-md text-gray-600 hover:bg-red-50 hover:text-red-600"
                title={t('floormap.selection.delete', 'Radera')}
                onClick={() => {
                  execute('shape.delete', { ids: [op.id] });
                  setSelectedElevOpeningId(null);
                }}
              >
                🗑
              </button>
            </div>
          );
        })()}

        {/* v2: the wall's surfaces — one chip that opens Väggdetaljer (paint and
            band per face, construction notes). The summary reads what is set. */}
        {currentSegment?.wall && (
          <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
            {!isPhone && !embedded && <button
              className="flex items-center gap-2 rounded-full border bg-white px-3 py-1.5 text-xs text-gray-700 shadow-md transition-colors hover:bg-gray-50"
              data-testid="elevation-import-open"
              onClick={() => setElevationImportOpen(true)}
            >
              {t('elevationImport.open', 'Hämta kakel och skåp från en ritning')}
            </button>}
            {/* In a frame the chip only reads: an empty wall has nothing to show and no one to ask. */}
            {!(embedded && !facePaint && !viewedBand && !currentSegment.wall.material && !currentSegment.wall.treatment) && <button
              className="flex items-center gap-2 rounded-full border bg-white px-3 py-1.5 text-xs text-gray-700 shadow-md transition-colors hover:bg-gray-50"
              data-testid="wall-surface-chip"
              onClick={openWallDetails}
            >
              {facePaint && (
                <span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ backgroundColor: facePaint }} />
              )}
              {[
                viewedBandPreset && viewedBand
                  ? `${t(viewedBandPreset.labelKey, viewedBandPreset.fallback)} ${Math.round(viewedBand.heightMM).toLocaleString('sv-SE')}`
                  : null,
                currentSegment.wall.material,
                currentSegment.wall.treatment,
                currentSegment.wall.treatmentColor,
              ]
                .filter(Boolean)
                .join(' · ') || t('elevation.wallSurfaceEmpty', 'Ange ytskikt för väggen')}
            </button>}
          </div>
        )}


        {/* Navigation arrows */}
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            'absolute top-1/2 -translate-y-1/2 z-10 h-12 w-12 bg-white/80 hover:bg-white shadow-lg',
            'left-20'
          )}
          onClick={goToPreviousSegment}
        >
          <ChevronLeft className="h-8 w-8" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-4 top-1/2 -translate-y-1/2 z-10 h-12 w-12 bg-white/80 hover:bg-white shadow-lg"
          onClick={goToNextSegment}
        >
          <ChevronRight className="h-8 w-8" />
        </Button>

        {/* Swipe indicator */}
        {isSwiping && (
          <div
            className="absolute inset-0 pointer-events-none flex items-center justify-center"
            style={{
              transform: `translateX(${swipeOffset * 0.3}px)`,
              opacity: Math.min(Math.abs(swipeOffset) / 100, 1),
            }}
          >
            <div className={cn(
              "bg-white/90 rounded-full px-6 py-3 shadow-lg",
              swipeOffset > 0 ? "text-blue-600" : "text-blue-600"
            )}>
              {swipeOffset > 0
                ? `← ${t('roomElevation.previousWall', 'Previous')}`
                : `${t('roomElevation.nextWall', 'Next')} →`
              }
            </div>
          </div>
        )}

        {/* Konva Stage */}
        <Stage
          ref={stageRef}
          width={dimensions.width}
          height={dimensions.height}
          onWheel={handleWheel}
          onClick={handleCanvasClick}
          onTap={handleCanvasClick}
          onMouseDown={handleStageMouseDown}
          onMouseMove={handleStageMouseMove}
          onMouseUp={handleStageMouseUp}
          onMouseLeave={handleStageMouseLeave}
          scaleX={zoom}
          scaleY={zoom}
          x={panX}
          y={panY}
          style={{ cursor: isPanning ? 'grabbing' : selectedUnifiedObject ? 'crosshair' : 'default' }}
        >
          <Layer>
            {/* Background - named for pan detection */}
            <Rect
              name="background"
              x={-1000}
              y={-1000}
              width={dimensions.width + 2000}
              height={dimensions.height + 2000}
              fill="#f3f4f6"
            />

            {visualization && currentSegment && (
              <>
                {/* Floor line */}
                <Line
                  points={[
                    visualization.wallX - 50,
                    visualization.wallY + visualization.wallHeight,
                    visualization.wallX + visualization.wallWidth + 50,
                    visualization.wallY + visualization.wallHeight,
                  ]}
                  stroke="#374151"
                  strokeWidth={3}
                />
                <KonvaText
                  x={visualization.wallX + visualization.wallWidth + 60}
                  y={visualization.wallY + visualization.wallHeight - 8}
                  text={t('roomElevation.floor', 'Floor')}
                  fontSize={12}
                  fill="#6b7280"
                />

                {/* Wall rectangle - solid if wall exists, dashed if no wall.
                    E4: tint the wall face with the room's actual wall paint
                    (wall_spec.main_color) when set, so the elevation reads as a
                    paint instruction; otherwise fall back to the subtle room tint. */}
                <Rect
                  x={visualization.wallX}
                  y={visualization.wallY}
                  width={visualization.wallWidth}
                  height={visualization.wallHeight}
                  fill={visualization.hasWall
                    ? (facePaint
                      ? facePaint
                      : OBJECT_STYLE.paper)
                    : '#fafafa'}
                  opacity={visualization.hasWall && facePaint ? 0.55 : 1}
                  stroke={OBJECT_STYLE.ink}
                  strokeWidth={(visualization.hasWall ? 1.5 : 1) / zoom}
                  dash={visualization.hasWall ? undefined : [10, 5]}
                  // Double-click the wall itself: Väggdetaljer, on the face you see.
                  onDblClick={currentSegment.wall ? openWallDetails : undefined}
                  onDblTap={currentSegment.wall ? openWallDetails : undefined}
                  name="elevation-wall-face"
                />
                {visualization.hasWall && isGlassWall(currentSegment?.wall) && (
                  <GlassFace x={visualization.wallX} y={visualization.wallY} width={visualization.wallWidth} height={visualization.wallHeight} zoom={zoom} />
                )}

                {/* The ceiling line says how high the room is (lamps hang from it); it and the floor open the room's panel. */}
                {room && (
                  <ElevationFloorAndCeiling
                    room={shapes.find((x) => x.id === room.id) ?? room}
                    frame={visualization}
                    zoom={zoom}
                    hasWall={visualization.hasWall}
                    interactive={!selectedUnifiedObject && !selectedOpeningKind && !textPlacementArmed}
                    ceilingMM={planCeilingMM(shapes, currentPlanId, getAdminDefaults().wallHeightMM)}
                  />
                )}

                {/* Show "No wall" message if no wall exists */}
                {!visualization.hasWall && (
                  <KonvaText
                    x={visualization.wallX + visualization.wallWidth / 2 - 50}
                    y={visualization.wallY + visualization.wallHeight / 2 - 10}
                    text={t('roomElevation.noWallDrawn', 'Ingen vägg ritad')}
                    fontSize={14}
                    fill="#9ca3af"
                    fontStyle="italic"
                  />
                )}

                {/* Material pattern (kakel/sten/betong) from the wall's surface instruction */}
                {visualization.hasWall && wallPatternImg && (
                  <Rect
                    x={visualization.wallX}
                    y={visualization.wallY}
                    width={visualization.wallWidth}
                    height={visualization.wallHeight}
                    fillPatternImage={wallPatternImg}
                    fillPatternRepeat="repeat"
                    fillPatternScaleX={10 * visualization.effectiveScale}
                    fillPatternScaleY={10 * visualization.effectiveScale}
                    listening={false}
                    perfectDrawEnabled={false}
                  />
                )}

                {/* Lower band of this face (tiles to 2 050, panel to 1 200): colour,
                    pattern, and its height written at the top edge. */}
                {visualization.hasWall && viewedBand && viewedBandPreset && (() => {
                  const h = Math.min(viewedBand.heightMM, visualization.wallHeightMM) * visualization.effectiveScale;
                  const top = visualization.wallY + visualization.wallHeight - h;
                  const scale = (viewedBand.material === 'mosaic' ? 5 : 10) * visualization.effectiveScale;
                  return (
                    <Group listening={false} name="elevation-band">
                      <Rect x={visualization.wallX} y={top} width={visualization.wallWidth} height={h} fill={viewedBand.color ?? viewedBandPreset.color} />
                      {viewedBandImg && (
                        <Rect x={visualization.wallX} y={top} width={visualization.wallWidth} height={h} fillPatternImage={viewedBandImg} fillPatternRepeat="repeat" fillPatternScaleX={scale} fillPatternScaleY={scale} perfectDrawEnabled={false} />
                      )}
                      <Line points={[visualization.wallX, top, visualization.wallX + visualization.wallWidth, top]} stroke="#6b7280" strokeWidth={1} dash={[6, 4]} />
                      <KonvaText
                        x={visualization.wallX + visualization.wallWidth - 160}
                        y={top - 14}
                        width={156}
                        align="right"
                        text={`${t(viewedBandPreset.labelKey, viewedBandPreset.fallback)} · ${Math.round(viewedBand.heightMM).toLocaleString('sv-SE')} mm`}
                        fontSize={10}
                        fill="#374151"
                      />
                    </Group>
                  );
                })()}
                {/* Drag the band's top edge to change its height (v2). */}
                {visualization.hasWall && viewedBand && currentSegment?.wall && (
                  <ElevationBandHandle
                    wallId={currentSegment.wall.id}
                    side={viewedSide}
                    roomId={room?.id}
                    x={visualization.wallX}
                    width={visualization.wallWidth}
                    topY={visualization.wallY + visualization.wallHeight - Math.min(viewedBand.heightMM, visualization.wallHeightMM) * visualization.effectiveScale}
                    floorY={visualization.wallY + visualization.wallHeight}
                    scale={visualization.effectiveScale}
                    wallHeightMM={visualization.wallHeightMM}
                    onDblClick={openWallDetails}
                  />
                )}

                {/* A wall standing against this face, cut: its two faces up to its height (Cowork F607). */}
                {visualization.hasWall &&
                  wallJoints.map((j) => {
                    const sc = visualization.effectiveScale;
                    const floor = visualization.wallY + visualization.wallHeight;
                    const top = floor - Math.min(j.heightMM, visualization.wallHeightMM) * sc;
                    const x0 = visualization.wallX + j.fromMm * sc, x1 = visualization.wallX + j.toMm * sc;
                    return (
                      <Group key={`joint-${j.wallId}`} name="elevation-wall-joint" listening={false}>
                        <Rect x={x0} y={top} width={x1 - x0} height={floor - top} fill="#e5e7eb" opacity={0.85} />
                        <Line points={[x0, floor, x0, top, x1, top, x1, floor]} stroke="#374151" strokeWidth={1} />
                      </Group>
                    );
                  })}

                {/* The room's skirting along the floor: the same runs the takeoff counts and 3D builds. */}
                {visualization.hasWall && room && currentSegment.wall && (
                  <ElevationSkirting
                    room={shapes.find((x) => x.id === room.id) ?? room}
                    shapes={shapes}
                    wallIds={segmentWallIds}
                    edge={currentSegment.edge}
                    pixelsPerMm={pixelsPerMm}
                    frame={visualization}
                    zoom={zoom}
                    interactive={!selectedUnifiedObject && !selectedOpeningKind && !textPlacementArmed}
                  />
                )}

                {/* Wall pattern (brick-like) - only if wall exists and no material pattern */}
                {visualization.hasWall && !wallPatternImg && !isGlassWall(currentSegment?.wall) && Array.from({ length: Math.ceil(visualization.wallHeight / 30) }).map((_, rowIndex) => (
                  <Line
                    key={`row-${rowIndex}`}
                    points={[
                      visualization.wallX,
                      visualization.wallY + rowIndex * 30,
                      visualization.wallX + visualization.wallWidth,
                      visualization.wallY + rowIndex * 30,
                    ]}
                    stroke="#d1d5db"
                    strokeWidth={0.5}
                    dash={[5, 10]}
                  />
                ))}

                {/* The import asks which length holds: the view's length dashed over the wall (import-review-dock). */}
                {lengthCompare && lengthCompare.wallId === currentSegment?.wall?.id && (
                  <LengthCompareLines frame={visualization} planMm={lengthCompare.planMm} viewMm={lengthCompare.viewMm} />
                )}

                {/* Width dimension label */}
                <Group>
                  <Line
                    points={[
                      visualization.wallX,
                      visualization.wallY - 40,
                      visualization.wallX + visualization.wallWidth,
                      visualization.wallY - 40,
                    ]}
                    stroke="#374151"
                    strokeWidth={1}
                  />
                  <Line
                    points={[
                      visualization.wallX,
                      visualization.wallY - 45,
                      visualization.wallX,
                      visualization.wallY - 35,
                    ]}
                    stroke="#374151"
                    strokeWidth={1}
                  />
                  <Line
                    points={[
                      visualization.wallX + visualization.wallWidth,
                      visualization.wallY - 45,
                      visualization.wallX + visualization.wallWidth,
                      visualization.wallY - 35,
                    ]}
                    stroke="#374151"
                    strokeWidth={1}
                  />
                  <KonvaText
                    x={visualization.wallX + visualization.wallWidth / 2 - 30}
                    y={visualization.wallY - 60}
                    text={formatDim(visualization.wallLengthMM)}
                    fontSize={14}
                    fontStyle="bold"
                    fill="#1f2937"
                  />
                </Group>

                {/* Height dimension label */}
                <Group>
                  <Line
                    points={[
                      visualization.wallX - 40,
                      visualization.wallY,
                      visualization.wallX - 40,
                      visualization.wallY + visualization.wallHeight,
                    ]}
                    stroke="#374151"
                    strokeWidth={1}
                  />
                  <Line
                    points={[
                      visualization.wallX - 45,
                      visualization.wallY,
                      visualization.wallX - 35,
                      visualization.wallY,
                    ]}
                    stroke="#374151"
                    strokeWidth={1}
                  />
                  <Line
                    points={[
                      visualization.wallX - 45,
                      visualization.wallY + visualization.wallHeight,
                      visualization.wallX - 35,
                      visualization.wallY + visualization.wallHeight,
                    ]}
                    stroke="#374151"
                    strokeWidth={1}
                  />
                  <KonvaText
                    x={visualization.wallX - 80}
                    y={visualization.wallY + visualization.wallHeight / 2 - 7}
                    text={formatDim(visualization.wallHeightMM)}
                    fontSize={14}
                    fontStyle="bold"
                    fill="#1f2937"
                    rotation={-90}
                  />
                </Group>

                {/* Openings (doors/windows) */}
                {visualization.openings.map((opening, index) => {
                  const openingWidthMM = opening.widthPixels / pixelsPerMm;
                  const openingWidth = openingWidthMM * visualization.effectiveScale;

                  // Opening height based on type
                  const isWindow = opening.type === 'window';
                  const isSlidingDoor = opening.type === 'sliding_door';
                  // The same height and sill as Öppningsdetaljer and 3D.
                  const { heightMM: openingHeightMM, sillMM: openingFromFloor } = openingHeights({
                    openingKind: opening.shape.openingKind ?? (isWindow ? 'window' : 'door'),
                    metadata: opening.shape.metadata,
                  });
                  const openingHeight = openingHeightMM * visualization.effectiveScale;

                  // Opening position
                  const openingX = visualization.wallX + opening.positionT * visualization.wallWidth - openingWidth / 2;
                  const openingY = visualization.wallY + visualization.wallHeight - openingHeight - (openingFromFloor * visualization.effectiveScale);

                  // The opening is a hole in the drawing: paper (glass a shade off it),
                  // an ink edge, and its label and measures in the grey of the hidden line.
                  const openingColor = OBJECT_STYLE.hiddenInk;
                  const openingFill = isWindow ? '#f3f5f6' : OBJECT_STYLE.paper;
                  // A niche opens on one face: seen from there a recess with its
                  // reveal, from the other side a hidden (dashed) outline.
                  const niche = nicheOf(opening.shape);
                  const nicheSeen = !niche || opening.shape.parentWallId !== currentSegment?.wall?.id || (niche.side === 1 ? 'front' : 'back') === viewedSide;

                  // v2 openings (store shape type 'opening') are editable here:
                  // slide along the wall, and select for width/flip/delete.
                  const storeOpening = shapes.find((st) => st.id === opening.shape.id && st.type === 'opening');
                  const isOpeningSelected = selectedElevOpeningId === opening.shape.id;
                  // A window or door is a big face, often half behind the
                  // cabinets: a drag across it draws the selection box, and
                  // only a selected opening slides (as rooms on the plan,
                  // Carl 2026-10-12; box over a kitchen, 2026-10-15).
                  const slides = !viewOnly && !!storeOpening && isOpeningSelected;

                  return (
                    <Group
                      key={`opening-${index}`}
                      draggable={slides}
                      dragBoundFunc={(pos) => ({ x: pos.x, y: 0 })}
                      onMouseDown={(e) => {
                        if (!slides) return;
                        isDraggingObjectRef.current = true;
                        e.cancelBubble = true;
                      }}
                      onClick={(e) => {
                        if (!storeOpening) return;
                        e.cancelBubble = true;
                        isDraggingObjectRef.current = false;
                        setSelectedElevOpeningId(opening.shape.id);
                        setSelectedObjectId(null);
                        useEditorUiStore.getState().setObjectDetailsId(null);
                      }}
                      onDblClick={(e) => {
                        if (!storeOpening) return;
                        e.cancelBubble = true;
                        setSelectedElevOpeningId(opening.shape.id);
                        useEditorUiStore.getState().setOpeningDetailsId(opening.shape.id);
                      }}
                      onDragEnd={(e) => {
                        if (!storeOpening || !currentSegment) return;
                        e.cancelBubble = true;
                        isDraggingObjectRef.current = false;
                        const dx = e.target.x();
                        e.target.position({ x: 0, y: 0 });
                        const centerScreen = openingX + openingWidth / 2 + dx;
                        const f = Math.max(
                          0,
                          Math.min(1, (centerScreen - visualization.wallX) / visualization.wallWidth)
                        );
                        const edge = currentSegment.edge;
                        // Slide along the opening's own wall: in a run of
                        // several walls it need not be the primary one.
                        const parent = shapes.find((w) => w.id === storeOpening.parentWallId) ?? visualization.wall!;
                        const frame = wallFrame(parent);
                        if (!frame) return;
                        const worldPoint = {
                          x: edge.start.x + (edge.end.x - edge.start.x) * f,
                          y: edge.start.y + (edge.end.y - edge.start.y) * f,
                        };
                        const { t: newT } = projectOntoWall(worldPoint, frame);
                        execute('shape.update', {
                          id: storeOpening.id,
                          updates: { positionOnWall: newT },
                        });
                      }}
                      onMouseEnter={(e) => {
                        if (!slides) return;
                        const container = e.target.getStage()?.container();
                        if (container) container.style.cursor = 'ew-resize';
                      }}
                      onMouseLeave={(e) => {
                        const container = e.target.getStage()?.container();
                        if (container) container.style.cursor = 'default';
                      }}
                    >
                      <Rect
                        name={niche ? 'elevation-niche' : isWindow ? 'elevation-window' : 'elevation-door'}
                        x={openingX}
                        y={openingY}
                        width={openingWidth}
                        height={openingHeight}
                        fill={niche ? (nicheSeen ? OBJECT_STYLE.tone : undefined) : openingFill}
                        stroke={isOpeningSelected ? '#2563eb' : niche && !nicheSeen ? OBJECT_STYLE.hiddenInk : OBJECT_STYLE.ink}
                        strokeWidth={(isOpeningSelected ? 1.5 : niche && !nicheSeen ? OBJECT_STYLE.linePx.hidden : 1.15) / zoom}
                        dash={niche && !nicheSeen ? OBJECT_STYLE.hiddenDashPx.map((d) => d / zoom) : undefined}
                      />
                      {niche && nicheSeen && (
                        // The reveal: the recess's back face, inset by its depth seen in perspective.
                        <Rect
                          x={openingX + Math.min(openingWidth, openingHeight) * 0.08}
                          y={openingY + Math.min(openingWidth, openingHeight) * 0.08}
                          width={openingWidth - Math.min(openingWidth, openingHeight) * 0.16}
                          height={openingHeight - Math.min(openingWidth, openingHeight) * 0.16}
                          stroke={OBJECT_STYLE.ink}
                          strokeWidth={OBJECT_STYLE.linePx.hair / zoom}
                          listening={false}
                        />
                      )}
                      {/* Opening label */}
                      {(!niche || nicheSeen) && (
                        <KonvaText
                          x={openingX + openingWidth / 2 - 20}
                          y={openingY + openingHeight / 2 - 6}
                          text={niche
                            ? t('roomElevation.niche', 'Nisch')
                            : isWindow
                              ? t('roomElevation.window', 'Window')
                              : isSlidingDoor
                                ? t('roomElevation.slidingDoor', 'Sliding Door')
                                : t('roomElevation.door', 'Door')}
                          fontSize={10}
                          fill={openingColor}
                        />
                      )}
                      {/* Opening width dimension - above the opening */}
                      <Line
                        points={[
                          openingX,
                          openingY - 15,
                          openingX + openingWidth,
                          openingY - 15,
                        ]}
                        stroke={openingColor}
                        strokeWidth={1}
                      />
                      <Line
                        points={[openingX, openingY - 20, openingX, openingY - 10]}
                        stroke={openingColor}
                        strokeWidth={1}
                      />
                      <Line
                        points={[openingX + openingWidth, openingY - 20, openingX + openingWidth, openingY - 10]}
                        stroke={openingColor}
                        strokeWidth={1}
                      />
                      <KonvaText
                        x={openingX + openingWidth / 2 - 15}
                        y={openingY - 30}
                        text={formatDim(openingWidthMM)}
                        fontSize={10}
                        fontStyle="bold"
                        fill={openingColor}
                      />
                      {/* Opening height dimension - on the right side */}
                      <Line
                        points={[
                          openingX + openingWidth + 8,
                          openingY,
                          openingX + openingWidth + 8,
                          openingY + openingHeight,
                        ]}
                        stroke={openingColor}
                        strokeWidth={1}
                      />
                      <Line
                        points={[openingX + openingWidth + 5, openingY, openingX + openingWidth + 11, openingY]}
                        stroke={openingColor}
                        strokeWidth={1}
                      />
                      <Line
                        points={[openingX + openingWidth + 5, openingY + openingHeight, openingX + openingWidth + 11, openingY + openingHeight]}
                        stroke={openingColor}
                        strokeWidth={1}
                      />
                      <KonvaText
                        x={openingX + openingWidth + 14}
                        y={openingY + openingHeight / 2 - 5}
                        text={formatDim(openingHeightMM)}
                        fontSize={9}
                        fill={openingColor}
                      />
                      {/* Height (and a window's sill) by dragging, like the objects' grips. */}
                      {isOpeningSelected && storeOpening && (
                        <ElevationOpeningHandles
                          opening={storeOpening}
                          box={{ x: openingX, y: openingY, width: openingWidth, height: openingHeight }}
                          scale={visualization.effectiveScale}
                          floorY={visualization.wallY + visualization.wallHeight}
                        />
                      )}
                    </Group>
                  );
                })}

                {/* Auto dimension chain (P2 parity): corner → opening edges →
                    corner below the floor line, mirroring the plan's chain for
                    a selected wall. Only when openings give it segments. */}
                {visualization.openings.length > 0 && (() => {
                  const chainY = visualization.wallY + visualization.wallHeight + 26;
                  const x0 = visualization.wallX;
                  const x1 = visualization.wallX + visualization.wallWidth;
                  const scale = visualization.effectiveScale;
                  // Spans along the wall: wall pieces solid in ink, openings dashed in
                  // the opening's grey — so a window's width never reads as a wall piece.
                  const spans: { from: number; to: number; opening: boolean }[] = [];
                  let at = x0;
                  const sorted = [...visualization.openings].sort((a, b) => a.positionT - b.positionT);
                  for (const op of sorted) {
                    const w = (op.widthPixels / pixelsPerMm) * scale;
                    const left = Math.max(at, x0 + op.positionT * visualization.wallWidth - w / 2);
                    const right = Math.min(x1, left + w);
                    if (left > at) spans.push({ from: at, to: left, opening: false });
                    if (right > left) spans.push({ from: left, to: right, opening: true });
                    at = Math.max(at, right);
                  }
                  if (x1 > at) spans.push({ from: at, to: x1, opening: false });
                  // A sliver of wall (< 100 mm) beside an opening is not a piece of its own:
                  // no tick pair, no label — it read as a stray extra wall.
                  const sliver = (sp: { from: number; to: number; opening: boolean }) =>
                    !sp.opening && (sp.to - sp.from) / scale < 100;
                  const ticks = new Set<number>([x0, x1]);
                  spans.forEach((sp, i) => {
                    if (sliver(sp)) return;
                    if (i > 0 && !sliver(spans[i - 1])) ticks.add(sp.from);
                    if (i < spans.length - 1 && !sliver(spans[i + 1])) ticks.add(sp.to);
                  });
                  return (
                    <Group listening={false}>
                      {spans.map((sp, i) => (
                        <Line
                          key={`chain-span-${i}`}
                          points={[sp.from, chainY, sp.to, chainY]}
                          stroke={sp.opening ? OBJECT_STYLE.hiddenInk : '#6b7280'}
                          strokeWidth={1}
                          dash={sp.opening ? OBJECT_STYLE.hiddenDashPx.map((v) => v * 1.5) : undefined}
                        />
                      ))}
                      {[...ticks].map((x) => (
                        <Line
                          key={`chain-tick-${x}`}
                          points={[x, chainY - 5, x, chainY + 5]}
                          stroke="#6b7280"
                          strokeWidth={1}
                        />
                      ))}
                      {spans.map((sp, i) => {
                        if (sliver(sp) || sp.to - sp.from < 24) return null; // too narrow for a label
                        return (
                          <KonvaText
                            key={`chain-label-${i}`}
                            x={(sp.from + sp.to) / 2 - 40}
                            y={chainY - 16}
                            width={80}
                            align="center"
                            text={formatDim((sp.to - sp.from) / scale)}
                            fontSize={10}
                            fill={sp.opening ? OBJECT_STYLE.hiddenInk : '#374151'}
                          />
                        );
                      })}
                    </Group>
                  );
                })()}

                {/* Object chains: the floor row under the wall (below the openings' chain),
                    the hung row above it. */}
                {chains.length > 0 && showChains && (() => {
                  const scale = visualization.effectiveScale;
                  const below = visualization.wallY + visualization.wallHeight + (visualization.openings.length > 0 ? 52 : 26);
                  const above = visualization.wallY - 14;
                  return (
                    <Group listening={false} name="object-chains">
                      {chains.map((chain) => {
                        const y = chain.row === 'floor' ? below : above;
                        const x = (mm: number) => visualization.wallX + mm * scale;
                        const ticks = new Set<number>(chain.spans.flatMap((sp) => [x(sp.fromMM), x(sp.toMM)]));
                        const places = chainLabelPlaces(chain.spans, scale);
                        return (
                          <Group key={chain.row} name={`chain-${chain.row}`}>
                            {chain.spans.map((sp, i) => (
                              <Line
                                key={`span-${i}`}
                                points={[x(sp.fromMM), y, x(sp.toMM), y]}
                                stroke={sp.kind === 'gap' ? OBJECT_STYLE.hiddenInk : '#6b7280'}
                                strokeWidth={1}
                                dash={sp.kind === 'gap' ? OBJECT_STYLE.hiddenDashPx.map((v) => v * 1.5) : undefined}
                              />
                            ))}
                            {[...ticks].map((tx) => (
                              <Line key={`tick-${tx}`} points={[tx, y - 4, tx, y + 4]} stroke="#6b7280" strokeWidth={1} />
                            ))}
                            {/* Every span says its number; one too narrow for it sits outside the chain's end, or above (F404). */}
                            {chain.spans.map((sp, i) => {
                              const place = places[i];
                              const labelX =
                                place === 'beforeStart' ? x(sp.fromMM) - 83
                                : place === 'afterEnd' ? x(sp.toMM) + 3
                                : (x(sp.fromMM) + x(sp.toMM)) / 2 - 40;
                              return (
                                <KonvaText
                                  key={`label-${i}`}
                                  name="chain-label"
                                  x={labelX}
                                  y={place === 'above' ? y - 24 : place === 'inside' ? y - 14 : y - 5}
                                  width={80}
                                  align={place === 'beforeStart' ? 'right' : place === 'afterEnd' ? 'left' : 'center'}
                                  text={chainDim(sp.toMM - sp.fromMM)}
                                  fontSize={9}
                                  fill={sp.kind === 'gap' ? OBJECT_STYLE.hiddenInk : '#374151'}
                                />
                              );
                            })}
                          </Group>
                        );
                      })}
                    </Group>
                  );
                })()}

                {visualization.wall && (
                  <ElevationWorktops
                    interactive
                    onPick={() => {
                      setSelectedObjectId(null);
                      elevSel.clear();
                    }}
                    objects={segmentObjects}
                    wall={visualization.wall}
                    wallX={visualization.wallX}
                    wallY={visualization.wallY}
                    wallLengthMM={visualization.wallLengthMM}
                    wallHeightMM={visualization.wallHeightMM}
                    scale={visualization.effectiveScale}
                    zoom={zoom}
                  />
                )}

                {/* Wall-attached objects (furniture, cabinets, etc.) - DRAGGABLE for bidirectional sync */}
                {segmentObjects.map((obj) => {
                  if (!obj.wallRelative || !visualization.wall) return null;

                  // Calculate elevation position
                  const pos = wallRelativeToElevation(
                    obj.wallRelative,
                    visualization.wall,
                    visualization.wallHeightMM,
                    0, // canvasHeight not used in calculation
                    visualization.effectiveScale,
                    visualization.wallX,
                    visualization.wallY
                  );

                  if (!pos) return null;

                  const objColor = getCategoryColor(obj.objectCategory);
                  const objStroke = getCategoryStroke(obj.objectCategory);
                  const isDragging = draggingObjectId === obj.id;

                  // Ensure minimum display size for small objects (at least 20px on screen)
                  const minDisplaySize = 20;
                  const displayWidth = Math.max(pos.width, minDisplaySize);
                  const displayHeight = Math.max(pos.height, minDisplaySize);

                  // Get object name for label
                  const objName = obj.name || obj.metadata?.objectId || t('roomElevation.object', 'Object');

                  // Use dragPosition if this object is being dragged, otherwise use calculated pos
                  const displayX = isDragging && dragPosition ? dragPosition.x : pos.x;
                  const displayY = isDragging && dragPosition ? dragPosition.y : pos.y;

                  // Check if object has comments
                  const commentCount = commentCounts[obj.id] || 0;
                  const hasComments = commentCount > 0;
                  const isCommentResolved = resolvedStatus[obj.id] || false;

                  // Check if object is selected (for details panel)
                  const isSelected = selectedObjectId === obj.id || elevSel.multiIds.includes(obj.id);
                  if (obj.type !== 'text') {
                    elevSel.boxesRef.current.set(obj.id, { x: pos.x, y: pos.y, width: displayWidth, height: displayHeight });
                  }

                  return (
                    <Group
                      key={`elev-obj-${obj.id}`}
                      name={`elev-obj-${obj.id}`}
                      x={displayX}
                      y={displayY}
                      draggable={!viewOnly}
                      onContextMenu={(e) => {
                        // Right-click to open context menu
                        e.evt.preventDefault();
                        if (viewOnly) return;
                        const stage = e.target.getStage();
                        if (stage) {
                          const containerRect = stage.container().getBoundingClientRect();
                          const pointer = stage.getPointerPosition();
                          if (pointer) {
                            handleObjectRightClick(
                              e,
                              obj.id,
                              containerRect.left + pointer.x,
                              containerRect.top + pointer.y
                            );
                          }
                        }
                      }}
                      onDblClick={(e) => {
                        e.cancelBubble = true;
                        // Text annotations: double-click edits the note text
                        if (obj.type === 'text') {
                          setTextEditShapeId(obj.id);
                          setTextDraft(obj.text ?? '');
                          return;
                        }
                        // One of several selected: the panel that edits them all.
                        if (elevSel.multiIds.includes(obj.id)) {
                          useEditorUiStore.getState().setMultiDetailsOpen(true);
                          return;
                        }
                        // Other objects: the same Objektdetaljer panel as the plan and 3D
                        elevSel.clickObject(obj.id, false);
                        useEditorUiStore.getState().setObjectDetailsId(obj.id);
                      }}
                      onMouseDown={(e) => {
                        // Immediately set ref to block Stage dragging (sync, before drag starts)
                        isDraggingObjectRef.current = true;
                        e.cancelBubble = true;
                      }}
                      onTouchStart={(e) => {
                        // Immediately set ref to block Stage dragging on touch devices
                        isDraggingObjectRef.current = true;
                        e.cancelBubble = true;
                      }}
                      onDragStart={(e) => {
                        e.cancelBubble = true;
                        isDraggingObjectRef.current = true;
                        setDraggingObjectId(obj.id);
                        setDragPosition({ x: pos.x, y: pos.y, width: displayWidth, height: displayHeight });
                      }}
                      onDragEnd={(e) => handleObjectDragEnd(obj, e)}
                      onClick={(e) => {
                        // Reset ref if click without drag
                        isDraggingObjectRef.current = false;
                        // A placement is armed: the click places it (an oven onto this tall unit goes in).
                        if (selectedUnifiedObject) {
                          e.cancelBubble = true;
                          handleCanvasClick(e);
                          return;
                        }
                        // Select the object (Shift: add or remove it); an open
                        // details panel follows to it.
                        e.cancelBubble = true;
                        if (e.evt.shiftKey && obj.type !== 'text') {
                          elevSel.clickObject(obj.id, true);
                          return;
                        }
                        // A click on one of several keeps them, so the second
                        // click of a double-click can open the panel for all.
                        if (elevSel.multiIds.includes(obj.id)) return;
                        elevSel.clickObject(obj.id, false);
                        if (useEditorUiStore.getState().objectDetailsId) {
                          useEditorUiStore.getState().setObjectDetailsId(obj.id);
                        }
                      }}
                      onDragMove={(e) => {
                        e.cancelBubble = true;
                        // Constrain vertical movement to keep object within wall bounds
                        const node = e.target;
                        const wallBottom = visualization.wallY + visualization.wallHeight;
                        const minY = visualization.wallY; // Can't go above wall top
                        const maxY = wallBottom - pos.height; // Can't go below floor

                        // Also constrain horizontal to wall bounds
                        const minX = visualization.wallX;
                        const maxX = visualization.wallX + visualization.wallWidth - pos.width;

                        let constrainedY = Math.max(minY, Math.min(maxY, node.y()));
                        let constrainedX = Math.max(minX, Math.min(maxX, node.x()));

                        // Snap like the plan (Cmd/Ctrl held: free).
                        const free = e.evt.metaKey || e.evt.ctrlKey || !useFloorMapStore.getState().projectSettings.objectSnapEnabled;
                        if (!free && obj.type !== 'text') {
                          const snapped = snapElevationDrag(obj, constrainedX, constrainedY, displayWidth, displayHeight);
                          constrainedX = Math.max(minX, Math.min(maxX, snapped.x));
                          constrainedY = Math.max(minY, Math.min(maxY, snapped.y));
                          setDragSnapLines(snapped.lines);
                        } else {
                          setDragSnapLines(null);
                        }

                        node.y(constrainedY);
                        node.x(constrainedX);

                        // Update drag position for smart dimensions
                        setDragPosition({ x: constrainedX, y: constrainedY, width: displayWidth, height: displayHeight });
                      }}
                      onMouseEnter={(e) => {
                        // Show hover tooltip and change cursor
                        const container = e.target.getStage()?.container();
                        if (container) container.style.cursor = 'pointer';
                        setHoveredObjectId(obj.id);
                        setHoverMousePosition({ x: e.evt.clientX, y: e.evt.clientY });
                      }}
                      onMouseLeave={(e) => {
                        // Hide hover tooltip and reset cursor
                        const container = e.target.getStage()?.container();
                        if (container) container.style.cursor = 'default';
                        setHoveredObjectId(null);
                        setHoverMousePosition(null);
                      }}
                      onMouseMove={(e) => {
                        // Update tooltip position as mouse moves over object
                        if (hoveredObjectId === obj.id) {
                          setHoverMousePosition({ x: e.evt.clientX, y: e.evt.clientY });
                        }
                      }}
                    >
                      {/* Render text note, unified object with SVG symbol, or legacy colored rectangle */}
                      {obj.type === 'text' ? (
                        <>
                          <Rect
                            width={displayWidth}
                            height={displayHeight}
                            fill="#fef9c3"
                            stroke={isSelected ? '#22c55e' : isDragging ? '#3b82f6' : '#eab308'}
                            strokeWidth={isSelected || isDragging ? 2 : 1}
                            cornerRadius={4}
                            shadowBlur={4}
                            shadowOpacity={0.15}
                          />
                          <KonvaText
                            x={6}
                            y={6}
                            width={displayWidth - 12}
                            height={displayHeight - 12}
                            text={obj.text || t('elevation.noteEmpty', 'Dubbelklicka för att skriva…')}
                            fontSize={Math.min(12, displayHeight / 3)}
                            fill={obj.text ? '#713f12' : '#a16207'}
                            wrap="word"
                            ellipsis
                            listening={false}
                          />
                        </>
                      ) : obj.metadata?.isUnifiedObject && obj.metadata?.unifiedObjectId ? (() => {
                        const unifiedDef = getUnifiedObjectById(obj.metadata.unifiedObjectId as string);
                        if (unifiedDef) {
                          const symbol = unifiedDef.elevationSymbol;
                          const [, , vbWidth, vbHeight] = symbol.viewBox.split(' ').map(Number);
                          const scaleX = displayWidth / vbWidth;
                          const scaleY = displayHeight / vbHeight;
                          const mmScale = visualization.effectiveScale;
                          // A drawn object is drawn at its true size — a 20 mm shelf board
                          // stays 20 mm; only the hit area grows to the 20 px minimum,
                          // around the drawing rather than down through the floor.
                          const grammarW = pos.width / mmScale;
                          const grammarH = pos.height / mmScale;
                          const hitX = unifiedDef.grammar ? (pos.width - displayWidth) / 2 : 0;
                          const hitY = unifiedDef.grammar ? (pos.height - displayHeight) / 2 : 0;

                          return (
                            <>
                              {/* Hit area for drag/selection; the selection reads as a thin
                                  outline, never a fill or a shadow on the drawing. */}
                              <Rect
                                x={hitX}
                                y={hitY}
                                width={displayWidth}
                                height={displayHeight}
                                fill="rgba(0,0,0,0.001)"
                                stroke={isDragging || isSelected ? '#2563eb' : undefined}
                                strokeWidth={1.5 / zoom}
                              />
                              {unifiedDef.grammar ? (
                                <GrammarShape
                                  prims={elevationPrims(
                                    unifiedDef.grammar,
                                    { w: grammarW, d: grammarH },
                                    { ...objectGrammarContext(obj), bottomMM: obj.wallRelative.elevationBottom ?? 0, keepsDoors: keepsDoors(obj, shapes), cutouts: hostCutouts(obj, shapes) }
                                  )}
                                  unitsPerMm={mmScale}
                                  screenPxPerMm={mmScale * zoom}
                                  w={grammarW}
                                  h={grammarH}
                                  color={objectTint(obj)}
                                  seed={obj.id}
                                />
                              ) : symbol.paths.map((path, index) => (
                                <Path
                                  key={index}
                                  data={path.d}
                                  fill={path.fill && path.fill !== 'none' ? objectColor(obj) ?? path.fill : undefined}
                                  stroke={path.stroke || '#374151'}
                                  strokeWidth={(path.strokeWidth || 2) * Math.min(scaleX, scaleY)}
                                  scaleX={scaleX}
                                  scaleY={scaleY}
                                  listening={false}
                                  perfectDrawEnabled={false}
                                />
                              ))}
                              {/* Name label — a drawn object already says what it is (code,
                                  doors, bowl); only the user's own box needs its name. */}
                              {displayWidth > 50 && displayHeight > 25 && (!unifiedDef.grammar || unifiedDef.grammar.kind === 'box') && (
                                <KonvaText
                                  x={4}
                                  y={displayHeight - 14}
                                  width={displayWidth - 8}
                                  text={objName}
                                  fontSize={9}
                                  fill={isDragging || isSelected ? '#1e40af' : '#6b7280'}
                                  wrap="none"
                                  ellipsis={true}
                                  listening={false}
                                />
                              )}
                            </>
                          );
                        }
                        return null;
                      })() : (
                        <>
                          {/* Legacy object rectangle */}
                          <Rect
                            x={0}
                            y={0}
                            width={displayWidth}
                            height={displayHeight}
                            fill={isDragging ? '#bfdbfe' : isSelected ? '#dcfce7' : objColor}
                            stroke={isDragging ? '#3b82f6' : isSelected ? '#22c55e' : objStroke}
                            strokeWidth={isDragging ? 3 : isSelected ? 3 : 2}
                            cornerRadius={2}
                            shadowColor={isDragging ? '#000' : isSelected ? '#22c55e' : undefined}
                            shadowBlur={isDragging ? 10 : isSelected ? 8 : 0}
                            shadowOpacity={isDragging ? 0.3 : isSelected ? 0.4 : 0}
                          />

                          {/* Object label (only if large enough) */}
                          {displayWidth > 40 && displayHeight > 20 && (
                            <KonvaText
                              x={4}
                              y={4}
                              width={displayWidth - 8}
                              text={objName}
                              fontSize={Math.min(10, displayHeight / 3)}
                              fill={isDragging ? '#1e40af' : objStroke}
                              wrap="none"
                              ellipsis={true}
                            />
                          )}

                          {/* Drag handle indicator (four dots pattern) */}
                          {displayWidth > 30 && displayHeight > 30 && (
                            <Group x={displayWidth / 2 - 6} y={displayHeight / 2 - 6}>
                              <Rect x={0} y={0} width={3} height={3} fill={objStroke} cornerRadius={1} />
                              <Rect x={6} y={0} width={3} height={3} fill={objStroke} cornerRadius={1} />
                              <Rect x={0} y={6} width={3} height={3} fill={objStroke} cornerRadius={1} />
                              <Rect x={6} y={6} width={3} height={3} fill={objStroke} cornerRadius={1} />
                            </Group>
                          )}
                        </>
                      )}

                      {/* Height above floor under the selected object only — a label under every
                          hanging unit and outlet read as clutter (facit 2026-10-13); the chains carry the run. */}
                      {obj.wallRelative.elevationBottom > 0 && !isDragging && isSelected && (
                        <KonvaText
                          x={0}
                          y={displayHeight + 3}
                          text={`↑${formatDim(obj.wallRelative.elevationBottom)}`}
                          fontSize={8}
                          fill="#6b7280"
                        />
                      )}

                      {/* Per-object finish (P2): colour/material instruction below the object */}
                      {typeof obj.metadata?.finishColor === 'string' && obj.metadata.finishColor && !isDragging && (
                        <KonvaText
                          x={0}
                          y={displayHeight + (obj.wallRelative.elevationBottom > 0 ? 13 : 3)}
                          text={obj.metadata.finishColor}
                          fontSize={8}
                          fill="#6b7280"
                        />
                      )}

                      {/* One of several selected: no grips to show it, so a hairline frame does. */}
                      {elevSel.multiIds.includes(obj.id) && (
                        <Rect
                          name="elevation-multi-frame"
                          x={-3 / zoom}
                          y={-3 / zoom}
                          width={displayWidth + 6 / zoom}
                          height={displayHeight + 6 / zoom}
                          stroke="#2563eb"
                          strokeWidth={1 / zoom}
                          listening={false}
                          perfectDrawEnabled={false}
                        />
                      )}

                      {/* Comment indicator - shows when object has comments */}
                      {hasComments && !isDragging && (
                        <Group
                          x={displayWidth - 8}
                          y={-8}
                          onClick={(e) => {
                            e.cancelBubble = true;
                            const stage = e.target.getStage();
                            if (stage) {
                              const containerRect = stage.container().getBoundingClientRect();
                              const pointer = stage.getPointerPosition();
                              if (pointer) {
                                handleOpenComments(obj.id, containerRect.left + pointer.x, containerRect.top + pointer.y);
                              }
                            }
                          }}
                          onMouseEnter={(e) => {
                            const container = e.target.getStage()?.container();
                            if (container) container.style.cursor = 'pointer';
                          }}
                          onMouseLeave={(e) => {
                            const container = e.target.getStage()?.container();
                            if (container) container.style.cursor = 'default';
                          }}
                        >
                          {/* Comment bubble background - green if resolved, blue if active */}
                          <Rect
                            x={0}
                            y={0}
                            width={16}
                            height={16}
                            fill={isCommentResolved ? '#22c55e' : '#3b82f6'}
                            cornerRadius={8}
                            shadowColor="#000"
                            shadowBlur={3}
                            shadowOpacity={0.2}
                          />
                          {/* Comment count or check mark */}
                          <KonvaText
                            x={isCommentResolved ? 3 : (commentCount > 9 ? 2 : 5)}
                            y={isCommentResolved ? 2 : 3}
                            text={isCommentResolved ? '✓' : (commentCount > 9 ? '9+' : String(commentCount))}
                            fontSize={isCommentResolved ? 11 : 9}
                            fontStyle="bold"
                            fill="white"
                          />
                        </Group>
                      )}

                      {/* Install indicator - green check when an electrical fixture is marked installed */}
                      {isElectricalShape(obj) && isShapeInstalled(obj, itemsByShape[obj.id]) && !isDragging && (
                        <Group x={-8} y={-8} listening={false}>
                          <Rect x={0} y={0} width={16} height={16} fill="#22c55e" cornerRadius={8} shadowColor="#000" shadowBlur={3} shadowOpacity={0.2} />
                          <KonvaText x={3} y={2} text="✓" fontSize={11} fontStyle="bold" fill="white" />
                        </Group>
                      )}
                    </Group>
                  );
                })}

                {/* What stands free in the room (an island, a bath), in front of the wall. */}
                {visualization.wall && freeObjects.length > 0 && (
                  <ElevationFreeObjects
                    objects={freeObjects}
                    wallX={visualization.wallX}
                    floorY={visualization.wallY + visualization.wallHeight}
                    scale={visualization.effectiveScale}
                    zoom={zoom}
                    ceilingMM={visualization.wallHeightMM}
                    selectedId={selectedObjectId}
                    onSelect={(id) => elevSel.clickObject(id, false)}
                    onOpen={(id) => {
                      elevSel.clickObject(id, false);
                      useEditorUiStore.getState().setObjectDetailsId(id);
                    }}
                  />
                )}

                {/* One plinth under each run of base units, over the cabinets' own pieces. */}
                {visualization.wall && (
                  <ElevationPlinths
                    objects={segmentObjects}
                    wall={visualization.wall}
                    wallX={visualization.wallX}
                    wallY={visualization.wallY}
                    wallLengthMM={visualization.wallLengthMM}
                    wallHeightMM={visualization.wallHeightMM}
                    scale={visualization.effectiveScale}
                    zoom={zoom}
                  />
                )}
                {visualization.wall && (
                  <ElevationEndPanels
                    objects={segmentObjects}
                    shapes={shapes}
                    wall={visualization.wall}
                    wallX={visualization.wallX}
                    wallY={visualization.wallY}
                    wallLengthMM={visualization.wallLengthMM}
                    wallHeightMM={visualization.wallHeightMM}
                    scale={visualization.effectiveScale}
                    zoom={zoom}
                  />
                )}

                {/* Resize grips on the selected object (v2) */}
                {selectedObjectId && !draggingObjectId && visualization.wall && (() => {
                  const obj = segmentObjects.find((o) => o.id === selectedObjectId && o.type !== 'text' && o.wallRelative);
                  if (!obj?.wallRelative) return null;
                  const pos = wallRelativeToElevation(obj.wallRelative, visualization.wall, visualization.wallHeightMM, 0, visualization.effectiveScale, visualization.wallX, visualization.wallY);
                  // Does screen-right run toward the end of the object's own wall? (A run of
                  // walls can hold one that the view walks backwards.)
                  const storedRel = shapes.find((s) => s.id === obj.id)?.wallRelative;
                  const host = storedRel ? shapes.find((s) => s.id === storedRel.wallId) : undefined;
                  const here = storedRel && host ? worldFromWallRelative(storedRel, host) : null;
                  const ahead = storedRel && host ? worldFromWallRelative({ ...storedRel, distanceFromWallStart: storedRel.distanceFromWallStart + 100 }, host) : null;
                  if (!pos || !here || !ahead || !currentSegment) return null;
                  const direction =
                    viewAlongMm(currentSegment.edge, ahead.center, pixelsPerMm) >= viewAlongMm(currentSegment.edge, here.center, pixelsPerMm) ? 1 : -1;
                  return (
                    <>
                      <ElevationResizeHandles
                        shape={obj}
                        box={{ x: pos.x, y: pos.y, width: Math.max(pos.width, 20), height: Math.max(pos.height, 20) }}
                        scale={visualization.effectiveScale}
                        direction={direction}
                        wallHeightMM={visualization.wallHeightMM}
                      />
                      <ElevationFrontJoints shape={obj} box={{ x: pos.x, y: pos.y, width: pos.width, height: pos.height }} scale={visualization.effectiveScale} />
                    </>
                  );
                })()}

                {/* Selection box: the plan's look. */}
                {elevSel.marquee && (
                  <Rect
                    name="elevation-marquee"
                    x={Math.min(elevSel.marquee.start.x, elevSel.marquee.end.x)}
                    y={Math.min(elevSel.marquee.start.y, elevSel.marquee.end.y)}
                    width={Math.abs(elevSel.marquee.end.x - elevSel.marquee.start.x)}
                    height={Math.abs(elevSel.marquee.end.y - elevSel.marquee.start.y)}
                    fill="rgba(37, 99, 235, 0.08)"
                    stroke="#2563eb"
                    strokeWidth={1 / zoom}
                    listening={false}
                    perfectDrawEnabled={false}
                  />
                )}

                {/* Snap guides while dragging: where the object caught an edge or a height. */}
                {draggingObjectId && dragSnapLines && visualization && (
                  <Group listening={false} name="elevation-snap-guides">
                    {dragSnapLines.xs.map((x, i) => (
                      <Line key={`sx${i}`} points={[x, visualization.wallY, x, visualization.wallY + visualization.wallHeight]} stroke="#2563eb" strokeWidth={1.5} dash={[6, 4]} />
                    ))}
                    {dragSnapLines.ys.map((g, i) => (
                      <Group key={`sy${i}`}>
                        <Line points={[visualization.wallX, g.y, visualization.wallX + visualization.wallWidth, g.y]} stroke="#2563eb" strokeWidth={1.5} dash={[6, 4]} />
                        {g.label && (
                          <>
                            <Rect x={visualization.wallX - 52} y={g.y - 9} width={46} height={18} cornerRadius={9} fill="#2563eb" />
                            <KonvaText x={visualization.wallX - 52} y={g.y - 5} width={46} align="center" text={g.label} fontSize={11} fill="#ffffff" />
                          </>
                        )}
                      </Group>
                    ))}
                  </Group>
                )}

                {/* Smart dimension lines during drag */}
                {draggingObjectId && dragPosition && visualization && (
                  <Group>
                    {/* Calculate dimensions in mm */}
                    {(() => {
                      const floorY = visualization.wallY + visualization.wallHeight;
                      const objBottom = dragPosition.y + dragPosition.height;

                      // Distance from floor in mm
                      const distanceFromFloorMM = (floorY - objBottom) / visualization.effectiveScale;

                      // Distance from left wall edge in mm
                      const distanceFromLeftMM = (dragPosition.x - visualization.wallX) / visualization.effectiveScale;

                      // Distance from right wall edge in mm
                      const distanceFromRightMM = ((visualization.wallX + visualization.wallWidth) - (dragPosition.x + dragPosition.width)) / visualization.effectiveScale;

                      const dimColor = '#3b82f6'; // Blue for dimensions
                      const dimTextColor = '#1e40af';

                      return (
                        <>
                          {/* Distance from floor - vertical line on the right side of object */}
                          {distanceFromFloorMM > 5 && (
                            <>
                              <Line
                                points={[
                                  dragPosition.x + dragPosition.width + 15,
                                  objBottom,
                                  dragPosition.x + dragPosition.width + 15,
                                  floorY,
                                ]}
                                stroke={dimColor}
                                strokeWidth={1.5}
                                dash={[4, 2]}
                              />
                              {/* End caps */}
                              <Line
                                points={[
                                  dragPosition.x + dragPosition.width + 10,
                                  objBottom,
                                  dragPosition.x + dragPosition.width + 20,
                                  objBottom,
                                ]}
                                stroke={dimColor}
                                strokeWidth={1.5}
                              />
                              <Line
                                points={[
                                  dragPosition.x + dragPosition.width + 10,
                                  floorY,
                                  dragPosition.x + dragPosition.width + 20,
                                  floorY,
                                ]}
                                stroke={dimColor}
                                strokeWidth={1.5}
                              />
                              {/* Dimension label with background */}
                              <Rect
                                x={dragPosition.x + dragPosition.width + 20}
                                y={(objBottom + floorY) / 2 - 10}
                                width={55}
                                height={20}
                                fill="white"
                                cornerRadius={3}
                                stroke={dimColor}
                                strokeWidth={1}
                              />
                              <KonvaText
                                x={dragPosition.x + dragPosition.width + 24}
                                y={(objBottom + floorY) / 2 - 5}
                                text={`↑ ${formatDim(distanceFromFloorMM)}`}
                                fontSize={11}
                                fontStyle="bold"
                                fill={dimTextColor}
                              />
                            </>
                          )}

                          {/* Distance from left wall edge - horizontal line above object */}
                          {distanceFromLeftMM > 5 && (
                            <>
                              <Line
                                points={[
                                  visualization.wallX,
                                  dragPosition.y - 20,
                                  dragPosition.x,
                                  dragPosition.y - 20,
                                ]}
                                stroke={dimColor}
                                strokeWidth={1.5}
                                dash={[4, 2]}
                              />
                              {/* End caps */}
                              <Line
                                points={[
                                  visualization.wallX,
                                  dragPosition.y - 25,
                                  visualization.wallX,
                                  dragPosition.y - 15,
                                ]}
                                stroke={dimColor}
                                strokeWidth={1.5}
                              />
                              <Line
                                points={[
                                  dragPosition.x,
                                  dragPosition.y - 25,
                                  dragPosition.x,
                                  dragPosition.y - 15,
                                ]}
                                stroke={dimColor}
                                strokeWidth={1.5}
                              />
                              {/* Dimension label */}
                              <Rect
                                x={(visualization.wallX + dragPosition.x) / 2 - 25}
                                y={dragPosition.y - 38}
                                width={50}
                                height={16}
                                fill="white"
                                cornerRadius={3}
                                stroke={dimColor}
                                strokeWidth={1}
                              />
                              <KonvaText
                                x={(visualization.wallX + dragPosition.x) / 2 - 20}
                                y={dragPosition.y - 35}
                                text={formatDim(distanceFromLeftMM)}
                                fontSize={10}
                                fontStyle="bold"
                                fill={dimTextColor}
                              />
                            </>
                          )}

                          {/* Distance from right wall edge - horizontal line below the left dimension */}
                          {distanceFromRightMM > 5 && (
                            <>
                              <Line
                                points={[
                                  dragPosition.x + dragPosition.width,
                                  dragPosition.y - 20,
                                  visualization.wallX + visualization.wallWidth,
                                  dragPosition.y - 20,
                                ]}
                                stroke="#10b981" // Green for right dimension
                                strokeWidth={1.5}
                                dash={[4, 2]}
                              />
                              {/* End caps */}
                              <Line
                                points={[
                                  dragPosition.x + dragPosition.width,
                                  dragPosition.y - 25,
                                  dragPosition.x + dragPosition.width,
                                  dragPosition.y - 15,
                                ]}
                                stroke="#10b981"
                                strokeWidth={1.5}
                              />
                              <Line
                                points={[
                                  visualization.wallX + visualization.wallWidth,
                                  dragPosition.y - 25,
                                  visualization.wallX + visualization.wallWidth,
                                  dragPosition.y - 15,
                                ]}
                                stroke="#10b981"
                                strokeWidth={1.5}
                              />
                              {/* Dimension label */}
                              <Rect
                                x={(dragPosition.x + dragPosition.width + visualization.wallX + visualization.wallWidth) / 2 - 25}
                                y={dragPosition.y - 38}
                                width={50}
                                height={16}
                                fill="white"
                                cornerRadius={3}
                                stroke="#10b981"
                                strokeWidth={1}
                              />
                              <KonvaText
                                x={(dragPosition.x + dragPosition.width + visualization.wallX + visualization.wallWidth) / 2 - 20}
                                y={dragPosition.y - 35}
                                text={formatDim(distanceFromRightMM)}
                                fontSize={10}
                                fontStyle="bold"
                                fill="#047857"
                              />
                            </>
                          )}
                        </>
                      );
                    })()}
                  </Group>
                )}

                {/* Segment label */}
                <KonvaText
                  x={visualization.wallX + visualization.wallWidth / 2 - 60}
                  // Below the dimension chain when there is one, never on top of it.
                  y={visualization.wallY + visualization.wallHeight + (visualization.openings.length > 0 ? 46 : 30) + (hasFloorChain ? 26 : 0)}
                  text={`${currentSegment.label} · ${getDirectionIcon(currentSegment.direction)} ${t(`directions.${currentSegment.direction}`, currentSegment.direction).toUpperCase()}`}
                  fontSize={12}
                  fill={OBJECT_STYLE.hiddenInk}
                />
              </>
            )}

            {/* Show message if this segment has no visualization */}
            {!visualization && currentSegment && (
              <KonvaText
                x={dimensions.width / 2 - 100}
                y={dimensions.height / 2}
                text={t('roomElevation.segmentTooSmall', 'Segment is too small to display')}
                fontSize={16}
                fill="#6b7280"
              />
            )}

            {/* Measurement line */}
            {measureStart && measureEnd && (() => {
              const x1 = measureStart.x;
              const y1 = measureStart.y;
              const x2 = measureEnd.x;
              const y2 = measureEnd.y;

              const dx = x2 - x1;
              const dy = y2 - y1;
              const distancePixels = Math.sqrt(dx * dx + dy * dy);

              // Convert to mm using the effective scale from visualization
              const distanceMm = visualization ? distancePixels / visualization.effectiveScale : distancePixels;

              const midX = (x1 + x2) / 2;
              const midY = (y1 + y2) / 2;

              if (distancePixels < 5) return null;

              // Scale-independent sizes
              const strokeWidth = 2 / zoom;
              const markerSize = 6 / zoom;
              const circleRadius = 4 / zoom;
              const labelWidth = 90 / zoom;
              const labelHeight = 24 / zoom;
              const fontSize = 14 / zoom;
              const dashSize = [8 / zoom, 4 / zoom];

              return (
                <Group listening={false}>
                  {/* Main measurement line */}
                  <Line
                    points={[x1, y1, x2, y2]}
                    stroke="#ef4444"
                    strokeWidth={strokeWidth}
                    dash={dashSize}
                  />
                  {/* Start point */}
                  <KonvaCircle x={x1} y={y1} radius={circleRadius} fill="#ef4444" />
                  {/* End point */}
                  <KonvaCircle x={x2} y={y2} radius={circleRadius} fill="#ef4444" />
                  {/* X markers at endpoints */}
                  <Line
                    points={[x1 - markerSize, y1 - markerSize, x1 + markerSize, y1 + markerSize]}
                    stroke="#ef4444"
                    strokeWidth={strokeWidth}
                  />
                  <Line
                    points={[x1 - markerSize, y1 + markerSize, x1 + markerSize, y1 - markerSize]}
                    stroke="#ef4444"
                    strokeWidth={strokeWidth}
                  />
                  <Line
                    points={[x2 - markerSize, y2 - markerSize, x2 + markerSize, y2 + markerSize]}
                    stroke="#ef4444"
                    strokeWidth={strokeWidth}
                  />
                  <Line
                    points={[x2 - markerSize, y2 + markerSize, x2 + markerSize, y2 - markerSize]}
                    stroke="#ef4444"
                    strokeWidth={strokeWidth}
                  />
                  {/* Distance label with background */}
                  <Rect
                    x={midX - labelWidth / 2}
                    y={midY - labelHeight - 4 / zoom}
                    width={labelWidth}
                    height={labelHeight}
                    fill="white"
                    stroke="#ef4444"
                    strokeWidth={strokeWidth / 2}
                    cornerRadius={4 / zoom}
                  />
                  <KonvaText
                    x={midX - labelWidth / 2 + 6 / zoom}
                    y={midY - labelHeight + 4 / zoom}
                    text={formatDim(distanceMm)}
                    fontSize={fontSize}
                    fill="#ef4444"
                    fontStyle="bold"
                  />
                </Group>
              );
            })()}
          </Layer>
        </Stage>

        {/* Instruktioner (Visning): the notes of the objects on this wall, in the margins */}
        <ElevationInstructions
          objects={segmentObjects}
          surfaces={elevationSurfaces}
          boxOf={elevationBoxOf}
          view={{ zoom, panX, panY }}
          size={dimensions}
          selectedId={selectedObjectId}
          onSelect={setSelectedObjectId}
        />

        {/* Right-click context menu */}
        {showContextMenu && (
          <div
            className="fixed bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-[300] min-w-[240px]"
            style={{ left: showContextMenu.x, top: showContextMenu.y }}
            onClick={(e) => e.stopPropagation()}
          >
            {elevSel.multiIds.includes(showContextMenu.objectId) && (
              <div className="px-1">
                <ArrangeMenuItems
                  itemClass="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-100"
                  onDone={() => setShowContextMenu(null)}
                />
              </div>
            )}
            <button
              className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2"
              onClick={() => handleOpenComments(showContextMenu.objectId, showContextMenu.x, showContextMenu.y)}
            >
              <MessageCircle className="h-4 w-4 text-blue-500" />
              {t('quickComment.addComment', 'Lägg till kommentar')}
            </button>
            <div className="border-t my-1" />
            <button
              className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2 text-gray-500"
              onClick={() => setShowContextMenu(null)}
            >
              <X className="h-4 w-4" />
              {t('common.cancel', 'Avbryt')}
            </button>
          </div>
        )}

        </div>

        {/* Objektdetaljer: the same panel as the plan and 3D (double-click an object) */}
        <ObjectDetailsPanel projectId={projectId} isDemo={isDemo} />
        {/* The phone reviews; the wall's thickness, height, colour and instruction are set on a computer. */}
        <WallDetailsPanel inElevation isReadOnly={isPhone} />
        <RoomFloorPanel />
        <OpeningDetailsPanel />
        <MultiDetailsPanel />
        <WorktopDetailsPanel />
      </div>

      {/* No page dots: the arrows, the wall menu and the mini plan already say which wall this is (avskalning 31 okt). */}

      {/* Inline Comments Popover */}
      {activeComment && (
        <InlineCommentPopover
          objectId={activeComment.objectId}
          projectId={projectId}
          position={activeComment.position}
          onClose={handleCloseComments}
          onCommentCountChange={(count) => handleCommentCountChange(activeComment.objectId, count)}
          onResolvedChange={(isResolved) => handleResolvedChange(activeComment.objectId, isResolved)}
          isResolved={resolvedStatus[activeComment.objectId] || false}
        />
      )}

      {/* Hover info tooltip - shows object type and dimensions */}
      <HoverInfoTooltip
        shape={hoveredObjectId ? segmentObjects.find(obj => obj.id === hoveredObjectId) || null : null}
        mousePosition={hoverMousePosition}
        unit="mm"
      />
    </div>
  );
};
