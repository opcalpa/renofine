/**
 * OpeningMesh - Renders doors, windows and passages inside the wall cut
 *
 * The wall itself is cut by WallMesh; this draws the casing (doors, sliding
 * doors) or casing + glass (windows, balcony doors) so the hole reads as what it is.
 * Passages are a bare hole and draw nothing.
 */

import * as THREE from 'three';
import type { ResolvedOpening } from '../utils/sceneModel';
import { wasDrag } from './clickSlop';
import { ghostMaterial } from '../utils/phase3d';

interface OpeningMeshProps {
  opening: ResolvedOpening;
  isSelected?: boolean;
  onClick?: () => void;
  /** Fasning shown and the opening is torn out. */
  demolish?: boolean;
}

const FRAME = 50;

export function OpeningMesh({ opening, isSelected, onClick, demolish = false }: OpeningMeshProps) {
  // A passage is a bare hole; a niche is the wall's own recess (WallMesh).
  if (opening.kind === 'passage' || opening.kind === 'niche') return null;

  const { start, end, bottom, top, thickness, kind } = opening;
  const width = Math.hypot(end.x - start.x, end.y - start.y);
  const height = top - bottom;
  if (width <= 0 || height <= 0) return null;

  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const position: [number, number, number] = [
    (start.x + end.x) / 2,
    bottom + height / 2,
    (start.y + end.y) / 2,
  ];
  // A balcony door is a door-high window: glass in the frame, no sill.
  const isWindow = kind === 'window' || kind === 'balcony_door';
  const frameColor = isSelected ? '#64B5F6' : isWindow ? '#f7f6f3' : '#e9e4dc';
  const depth = thickness + 10;
  // Torn out with its wall (or on its own): a ghost like the wall.
  const ghost = ghostMaterial(demolish);

  return (
    <group
      position={position}
      rotation={[0, -angle, 0]}
      onClick={(e) => {
        e.stopPropagation();
        if (!wasDrag(e)) onClick?.();
      }}
    >
      <mesh position={[0, height / 2 - FRAME / 2, 0]}>
        <boxGeometry args={[width, FRAME, depth]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} {...ghost} />
      </mesh>
      <mesh position={[-width / 2 + FRAME / 2, 0, 0]}>
        <boxGeometry args={[FRAME, height, depth]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} {...ghost} />
      </mesh>
      <mesh position={[width / 2 - FRAME / 2, 0, 0]}>
        <boxGeometry args={[FRAME, height, depth]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} {...ghost} />
      </mesh>

      {isWindow && (
        <>
          <mesh position={[0, -height / 2 + FRAME / 2, 0]}>
            <boxGeometry args={[width, FRAME, depth]} />
            <meshStandardMaterial color={frameColor} roughness={0.6} {...ghost} />
          </mesh>
          <mesh>
            <boxGeometry args={[width - FRAME * 2, height - FRAME * 2, 10]} />
            <meshPhysicalMaterial
              color="#bfe3f5"
              transparent
              opacity={0.35}
              roughness={0}
              metalness={0}
              side={THREE.DoubleSide}
            />
          </mesh>
        </>
      )}
    </group>
  );
}
