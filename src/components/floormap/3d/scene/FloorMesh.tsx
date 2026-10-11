/**
 * FloorMesh - Renders a room floor as 3D geometry
 *
 * Converts room polygon coordinates to a floor plane. The floor's laying
 * (staves, planks, tiles) is the plan's own drawing, painted into a texture
 * over the room by the same function (floorPattern.ts).
 */

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { floorColor } from '../utils/sceneModel';
import { drawFloorPattern, floorPatternFor, floorRun, reach, PATTERN_STROKE, type FloorPattern } from '../../canvas/utils/floorPattern';

interface FloorMeshProps {
  room: FloorMapShape;
  isSelected?: boolean;
  onClick?: () => void;
}

/** Texture pixels per mm, and the largest side a texture may have. */
const TEXTURE_PX_PER_MM = 0.25;
const MAX_TEXTURE_PX = 2048;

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
  const run = floorRun(points);
  drawFloorPattern(ctx, pattern, {
    origin: run.origin,
    angle: run.angle,
    radius: reach(run.origin, points),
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

export function FloorMesh({ room, isSelected, onClick }: FloorMeshProps) {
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
  // room's plan colour as it reads over white.
  const color = isSelected ? '#E3F2FD' : floorColor(room);
  const pattern = floorPatternFor(room.surfacePattern, room.surfaceLabel);
  const patternKey = pattern ? `${pattern.laying}:${pattern.w}:${pattern.l}` : '';

  const texture = useMemo(
    () => (pattern && coords?.points?.length >= 3 ? floorTexture(coords.points, pattern, color) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key is the pattern's identity
    [coords, patternKey, color]
  );
  useEffect(() => () => texture?.dispose(), [texture]);

  if (!floorShape) return null;

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 1, 0]} // Slightly above 0 to avoid z-fighting
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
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
  );
}
