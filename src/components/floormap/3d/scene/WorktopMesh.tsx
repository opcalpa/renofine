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
import { slabLookOf } from '../../canvas/utils/slabPattern';
import { slabFinish } from '../../canvas/utils/slabMaterials';
import { useSlabTextures } from './slabTexture';

const SELECTED_INK = '#2563eb';

interface WorktopMeshProps {
  worktop: SceneWorktop;
  isSelected?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
}

export function WorktopMesh({ worktop, isSelected, onClick, onDoubleClick }: WorktopMeshProps) {
  const { centerX, centerY, bottom, length, depth, thickness, rotationDeg, color, spec } = worktop;
  const finish = slabFinish(spec?.material);
  const tint = color ?? OBJECT_STYLE.tone;
  const splash = worktop.againstWall ? spec?.splashbackMM ?? 0 : 0;
  const [top] = useSlabTextures(slabLookOf(spec?.material), [[length, depth]], tint, worktop.ids[0] ?? '');
  // Box faces: +x, −x, +y (top), −y, +z, −z.
  const face = (i: number) => (
    <meshStandardMaterial
      key={i}
      attach={`material-${i}`}
      color={i === 2 && top ? '#ffffff' : tint}
      map={i === 2 ? top : null}
      roughness={finish.roughness}
      metalness={finish.metalness}
      polygonOffset
      polygonOffsetFactor={1}
      polygonOffsetUnits={1}
    />
  );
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
      {[0, 1, 2, 3, 4, 5].map(face)}
      <Edges threshold={20} color={isSelected ? SELECTED_INK : OBJECT_STYLE.ink} />
      {splash > 0 && (
        // Stänkskiva: up the wall from the top's back edge, as thick as the top.
        <mesh position={[0, thickness / 2 + splash / 2, -depth / 2 + thickness / 2]} castShadow receiveShadow>
          <boxGeometry args={[length, splash, thickness]} />
          <meshStandardMaterial color={tint} roughness={finish.roughness} metalness={finish.metalness} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
          <Edges threshold={20} color={isSelected ? SELECTED_INK : OBJECT_STYLE.ink} />
        </mesh>
      )}
    </mesh>
  );
}
