/**
 * One worktop slab over a run of base units, in the colour of its material
 * (or the chosen colour), with the architect's ink on its edges like the
 * cabinets under it. A double-click opens Bänkskivedetaljer for the run.
 */

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';
import type { SceneWorktop } from '../utils/sceneWorktops';
import { wasDrag } from './clickSlop';
import { drawSlabPattern, seedOf, slabLookOf } from '../../canvas/utils/slabPattern';

const SELECTED_INK = '#2563eb';

/** Stone and steel catch a little light; laminate and wood stay matt. */
const FINISH: Record<string, { roughness: number; metalness: number }> = {
  marble: { roughness: 0.45, metalness: 0 },
  stone: { roughness: 0.55, metalness: 0 },
  steel: { roughness: 0.4, metalness: 0.35 },
};

const TEXTURE_PX_PER_MM = 0.6;

/** The material's look on the top face, in its colour; null for a plain top. */
function useTopTexture(material: string | undefined, length: number, depth: number, tint: string, seedKey: string) {
  const look = slabLookOf(material);
  const texture = useMemo(() => {
    if (look === 'plain' || typeof document === 'undefined') return null;
    const k = Math.min(TEXTURE_PX_PER_MM, 2048 / Math.max(length, depth));
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(length * k);
    canvas.height = Math.ceil(depth * k);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(k, k);
    drawSlabPattern(ctx, look, length, depth, { pxPerMm: k, seed: seedOf(seedKey) });
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }, [look, length, depth, tint, seedKey]);
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

interface WorktopMeshProps {
  worktop: SceneWorktop;
  isSelected?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
}

export function WorktopMesh({ worktop, isSelected, onClick, onDoubleClick }: WorktopMeshProps) {
  const { centerX, centerY, bottom, length, depth, thickness, rotationDeg, color, spec } = worktop;
  const finish = (spec?.material && FINISH[spec.material]) || { roughness: 0.85, metalness: 0 };
  const tint = color ?? OBJECT_STYLE.tone;
  const splash = worktop.againstWall ? spec?.splashbackMM ?? 0 : 0;
  const top = useTopTexture(spec?.material, Math.round(length), Math.round(depth), tint, worktop.ids[0] ?? '');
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
