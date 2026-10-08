/**
 * ObjectMesh - Renders a placed library object as a box
 *
 * Footprint (width × depth) and rotation come from the plan, height and
 * elevation from the object (wall-mounted cabinets float at their elevation).
 */

import type { SceneObject } from '../utils/sceneObjects';
import { getCategoryColor } from '../utils/geometryBuilder';

interface ObjectMeshProps {
  object: SceneObject;
  isSelected?: boolean;
  onClick?: () => void;
}

export function ObjectMesh({ object, isSelected, onClick }: ObjectMeshProps) {
  const { centerX, centerY, width, depth, height, bottom, rotationDeg, category } = object;

  return (
    <mesh
      position={[centerX, bottom + height / 2, centerY]}
      rotation={[0, (-rotationDeg * Math.PI) / 180, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[width, height, depth]} />
      <meshStandardMaterial
        color={isSelected ? '#64B5F6' : getCategoryColor(category)}
        roughness={0.7}
        metalness={0.1}
      />
    </mesh>
  );
}
