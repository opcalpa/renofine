/**
 * One worktop slab over a run of base units, in the colour of its material
 * (or the chosen colour), with the architect's ink on its edges like the
 * cabinets under it. A double-click opens Bänkskivedetaljer for the run.
 */

import type { ThreeEvent } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';
import type { SceneWorktop } from '../utils/sceneWorktops';
import { wasDrag } from './clickSlop';

const SELECTED_INK = '#2563eb';

/** Stone and steel catch a little light; laminate and wood stay matt. */
const FINISH: Record<string, { roughness: number; metalness: number }> = {
  stone: { roughness: 0.55, metalness: 0 },
  composite: { roughness: 0.6, metalness: 0 },
  steel: { roughness: 0.4, metalness: 0.35 },
};

interface WorktopMeshProps {
  worktop: SceneWorktop;
  isSelected?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
}

export function WorktopMesh({ worktop, isSelected, onClick, onDoubleClick }: WorktopMeshProps) {
  const { centerX, centerY, bottom, length, depth, thickness, rotationDeg, color, spec } = worktop;
  const finish = (spec?.material && FINISH[spec.material]) || { roughness: 0.85, metalness: 0 };
  return (
    <mesh
      name="worktop-3d"
      position={[centerX, bottom + thickness / 2, centerY]}
      rotation={[0, (-rotationDeg * Math.PI) / 180, 0]}
      castShadow
      receiveShadow
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        if (!wasDrag(e)) onClick?.();
      }}
      onDoubleClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        e.nativeEvent.preventDefault();
        onDoubleClick?.();
      }}
    >
      <boxGeometry args={[length, thickness, depth]} />
      <meshStandardMaterial
        color={color ?? OBJECT_STYLE.tone}
        roughness={finish.roughness}
        metalness={finish.metalness}
        polygonOffset
        polygonOffsetFactor={1}
        polygonOffsetUnits={1}
      />
      <Edges threshold={20} color={isSelected ? SELECTED_INK : OBJECT_STYLE.ink} />
    </mesh>
  );
}
