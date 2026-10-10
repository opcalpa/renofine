/**
 * ObjectMesh - Renders a placed library object as a box, or a drawn custom
 * object (L-shaped sofa, corner desk) as its outline extruded to its height.
 *
 * Footprint (width × depth) and rotation come from the plan, height and
 * elevation from the object (wall-mounted cabinets float at their elevation),
 * colour from the user's pick when there is one.
 */

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { SceneObject } from '../utils/sceneObjects';
import { getCategoryColor } from '../utils/geometryBuilder';

interface ObjectMeshProps {
  object: SceneObject;
  isSelected?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
}

/**
 * The outline extruded upwards. Plan y maps to scene +Z, so the 2D shape is
 * built with y negated and turned from the XY plane onto the floor.
 */
function useFootprintGeometry(
  footprint: SceneObject['footprint'],
  height: number
): THREE.ExtrudeGeometry | null {
  // Keyed by value: the scene resolver hands a fresh array on every sync.
  const key = footprint ? JSON.stringify(footprint) : '';
  const geometry = useMemo(() => {
    if (!footprint) return null;
    const outline = new THREE.Shape(footprint.map((p) => new THREE.Vector2(p.x, -p.y)));
    const geo = new THREE.ExtrudeGeometry(outline, { depth: height, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    return geo;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, height]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry;
}

export function ObjectMesh({ object, isSelected, onClick, onDoubleClick }: ObjectMeshProps) {
  const { centerX, centerY, width, depth, height, bottom, rotationDeg, category, color, footprint } = object;
  const extruded = useFootprintGeometry(footprint, height);

  const material = (
    <meshStandardMaterial
      color={isSelected ? '#64B5F6' : color ?? getCategoryColor(category)}
      roughness={0.7}
      metalness={0.1}
    />
  );
  const common = {
    rotation: [0, (-rotationDeg * Math.PI) / 180, 0] as [number, number, number],
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onClick?.();
    },
    onDoubleClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      // The camera's own double-click (centre/walk there) leaves this one alone.
      e.nativeEvent.preventDefault();
      onDoubleClick?.();
    },
    castShadow: true,
    receiveShadow: true,
  };

  if (extruded) {
    return (
      <mesh {...common} position={[centerX, bottom, centerY]} geometry={extruded}>
        {material}
      </mesh>
    );
  }
  return (
    <mesh {...common} position={[centerX, bottom + height / 2, centerY]}>
      <boxGeometry args={[width, height, depth]} />
      {material}
    </mesh>
  );
}
