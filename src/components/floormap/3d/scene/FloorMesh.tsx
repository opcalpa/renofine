/**
 * FloorMesh - Renders a room floor as 3D geometry
 *
 * Converts room polygon coordinates to a floor plane. The floor's laying
 * (staves, planks, tiles) is the plan's own drawing, painted into a texture
 * over the room by the same function (floorPattern.ts).
 */

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { floorColor } from '../utils/sceneModel';
import { drawFloor, floorPieces, PATTERN_STROKE, type FloorPattern } from '../../canvas/utils/floorPattern';
import { wasDrag } from './clickSlop';

interface FloorMeshProps {
  room: FloorMapShape;
  isSelected?: boolean;
  /** `adding`: Shift was held (the floor never joins a selection of things). */
  onClick?: (adding: boolean) => void;
  /** Gå: a click on this floor, where it is seen first, walks there (scene mm); hover shows the ring. */
  onWalk?: (x: number, z: number) => void;
  onWalkHover?: (p: { x: number; z: number } | null) => void;
  onDoubleClick?: () => void;
}

/** Texture pixels per mm, and the largest side a texture may have. */
const TEXTURE_PX_PER_MM = 0.25;
const MAX_TEXTURE_PX = 2048;

/** The selection outline: object ink, just above the floor (y = 1). */
const SELECTED_INK = '#2563eb';
const OUTLINE_Y = 4;

/** The floor's pieces in its tone, as a texture spanning the room's bounding box. */
function floorTexture(points: { x: number; y: number }[], pattern: FloorPattern, tint: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  if (w <= 0 || h <= 0) return null;
  const k = Math.min(TEXTURE_PX_PER_MM, MAX_TEXTURE_PX / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * k);
  canvas.height = Math.ceil(h * k);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(k, k);
  ctx.translate(-x0, -y0);
  drawFloor(ctx, pattern, points, {
    pxPerMm: k,
    stroke: PATTERN_STROKE,
    lineWidthPx: 1,
    shade: pattern.wood && tint.startsWith('#') ? tint : null,
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  // ShapeGeometry's UVs are the shape's own (x, −y): map the box onto 0..1.
  texture.repeat.set(1 / w, 1 / h);
  texture.offset.set(-x0 / w, (y0 + h) / h);
  return texture;
}

export function FloorMesh({ room, isSelected, onClick, onDoubleClick, onWalk, onWalkHover }: FloorMeshProps) {
  // Get polygon coordinates (already converted to mm)
  const coords = room.coordinates as PolygonCoordinates;

  // Create floor shape from polygon points
  const floorShape = useMemo(() => {
    if (!coords || !coords.points || coords.points.length < 3) return null;

    const shape = new THREE.Shape();
    const points = coords.points;

    // The -90° X rotation below maps (x, y, 0) → (x, 0, -y). Walls, openings
    // and objects all sit at Z = +floorPlanY (floorPlanToThreeJS), so the
    // polygon is fed -y here — otherwise every floor lands mirrored across the
    // X axis, away from its own walls.
    shape.moveTo(points[0].x, -points[0].y);
    for (let i = 1; i < points.length; i++) {
      shape.lineTo(points[i].x, -points[i].y);
    }
    shape.closePath();

    return shape;
  }, [coords]);

  // Same finish tint as the 2D plan (surfaceTint from floor_spec), else the
  // room's plan colour as it reads over white. Selection never repaints the
  // floor — it draws the room's outline in ink, like a selected object.
  const color = floorColor(room);
  const outline = useMemo(
    () =>
      coords?.points?.length >= 3
        ? [...coords.points, coords.points[0]].map((p) => [p.x, OUTLINE_Y, p.y] as [number, number, number])
        : null,
    [coords]
  );
  const pattern = floorPieces(room.surfacePattern, room.surfaceLabel, room.floorLayout);
  const patternKey = pattern ? JSON.stringify(pattern) : '';

  const texture = useMemo(
    () => (pattern && coords?.points?.length >= 3 ? floorTexture(coords.points, pattern, color) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key is the pattern's identity
    [coords, patternKey, color]
  );
  useEffect(() => () => texture?.dispose(), [texture]);

  if (!floorShape) return null;

  return (
    <>
      {isSelected && outline && <Line points={outline} color={SELECTED_INK} lineWidth={2} />}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 1, 0]} // Slightly above 0 to avoid z-fighting
        onClick={(e) => {
          e.stopPropagation();
          if (wasDrag(e)) return;
          // Walking, the floor is what you walk on: only floor seen first, not floor behind a wall or under a cabinet.
          if (onWalk) {
            if (e.intersections[0]?.object === e.eventObject && !e.nativeEvent.shiftKey) onWalk(e.point.x, e.point.z);
            return;
          }
          onClick?.(e.nativeEvent.shiftKey);
        }}
        onPointerMove={onWalkHover ? (e) => onWalkHover(e.intersections[0]?.object === e.eventObject ? { x: e.point.x, z: e.point.z } : null) : undefined}
        onPointerOut={onWalkHover ? () => onWalkHover(null) : undefined}
        onDoubleClick={(e) => {
          // Only when the floor is what was hit first: a double-click on a cabinet standing on it is the cabinet's.
          if (!onDoubleClick || e.intersections[0]?.object !== e.eventObject) return;
          e.stopPropagation();
          if (!wasDrag(e)) onDoubleClick();
        }}
        receiveShadow
      >
        <shapeGeometry args={[floorShape]} />
        <meshStandardMaterial
          color={texture ? '#ffffff' : color}
          map={texture}
          roughness={0.9}
          metalness={0.0}
          side={THREE.DoubleSide}
        />
      </mesh>
    </>
  );
}
