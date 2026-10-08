/**
 * FloorMesh - Renders a room floor as 3D geometry
 *
 * Converts room polygon coordinates to a floor plane
 */

import { useMemo } from 'react';
import * as THREE from 'three';
import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { floorColor } from '../utils/sceneModel';

interface FloorMeshProps {
  room: FloorMapShape;
  isSelected?: boolean;
  onClick?: () => void;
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

  if (!floorShape) return null;

  // Same finish tint as the 2D plan (surfaceTint from floor_spec), else the
  // room's plan colour as it reads over white.
  const color = isSelected ? '#E3F2FD' : floorColor(room);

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
        color={color}
        roughness={0.9}
        metalness={0.0}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
