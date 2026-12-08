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
import { slabLookOf } from '../../canvas/utils/slabPattern';
import { slabFinish } from '../../canvas/utils/slabMaterials';
import { useSlabTextures } from './slabTexture';
import { DEMOLISH_INK_3D, EXISTING_TONE_3D, ghostMaterial, type Look3d } from '../utils/phase3d';
import { sinkBowlOutlines } from '../utils/kitchenForms';

const SELECTED_INK = '#2563eb';

interface WorktopMeshProps {
  worktop: SceneWorktop;
  isSelected?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
  /** Fasning: grey when it stays, a ghost when its units are torn out. */
  look?: Look3d;
}

export function WorktopMesh({ worktop, isSelected, onClick, onDoubleClick, look = 'plain' }: WorktopMeshProps) {
  const { centerX, centerY, bottom, length, depth, thickness, rotationDeg, color, spec } = worktop;
  const finish = slabFinish(spec?.material);
  const tint = look === 'muted' ? EXISTING_TONE_3D : color ?? OBJECT_STYLE.tone;
  const ghost = ghostMaterial(look === 'demolish');
  const ink = isSelected ? SELECTED_INK : look === 'demolish' ? DEMOLISH_INK_3D : OBJECT_STYLE.ink;
  // Torn out: its edges dashed, as the plan draws what goes.
  const dash = look === 'demolish' ? { dashed: true, dashSize: 60, gapSize: 30 } : {};
  const splash = worktop.againstWall ? spec?.splashbackMM ?? 0 : 0;
  const [top] = useSlabTextures(slabLookOf(spec?.material), [[length, depth]], tint, worktop.ids[0] ?? '');
  const cut = useCutSlab(worktop);
  // Box faces: +x, −x, +y (top), −y, +z, −z.
  const face = (i: number, slot = i) => (
    <meshStandardMaterial
      key={slot}
      attach={`material-${slot}`}
      color={i === 2 && top && look === 'plain' ? '#ffffff' : tint}
      map={i === 2 && look === 'plain' ? top : null}
      {...ghost}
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
      castShadow={look !== 'demolish'}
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
      {cut ? (
        <>
          <primitive object={cut} attach="geometry" />
          {/* An extrusion's groups: 0 the top and underside, 1 the edges. */}
          {face(2, 0)}
          {face(0, 1)}
        </>
      ) : (
        <>
          <boxGeometry args={[length, thickness, depth]} />
          {[0, 1, 2, 3, 4, 5].map(face)}
        </>
      )}
      <Edges threshold={20} color={ink} {...dash} />
      {splash > 0 && (
        // Stänkskiva: up the wall from the top's back edge, as thick as the top.
        <mesh position={[0, thickness / 2 + splash / 2, -depth / 2 + thickness / 2]} castShadow receiveShadow>
          <boxGeometry args={[length, splash, thickness]} />
          <meshStandardMaterial color={tint} roughness={finish.roughness} metalness={finish.metalness} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} {...ghost} />
          <Edges threshold={20} color={ink} {...dash} />
        </mesh>
      )}
    </mesh>
  );
}

/**
 * The slab with its sinks' bowls cut through it, so the bowls are seen sunk in the top (3D-ronden 8 dec, D4); null
 * without a sink, and the plain box is drawn. Top and underside keep the box's texture coordinates.
 */
function useCutSlab(worktop: SceneWorktop): THREE.BufferGeometry | null {
  const { length, depth, thickness, cutouts } = worktop;
  const sinks = cutouts.filter((c) => c.kind === 'sink');
  const key = JSON.stringify([length, depth, thickness, sinks]);
  const geometry = useMemo(() => {
    if (!sinks.length) return null;
    // Plan z (toward the front) maps to scene +Z: the shape is built with z negated and turned onto the floor.
    const shape = new THREE.Shape([
      new THREE.Vector2(-length / 2, depth / 2),
      new THREE.Vector2(length / 2, depth / 2),
      new THREE.Vector2(length / 2, -depth / 2),
      new THREE.Vector2(-length / 2, -depth / 2),
    ]);
    for (const c of sinks) {
      const dx = c.fromLeftMM - length / 2;
      const dz = c.fromBackMM - depth / 2;
      for (const hole of sinkBowlOutlines(c.widthMM, c.depthMM, c.bowls)) {
        shape.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(p.x + dx, -(p.z + dz)))));
      }
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 4 });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, -thickness / 2, 0);
    // The box's top face coordinates: u along x, v from the front edge back.
    const pos = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + length / 2) / length, 1 - (pos.getZ(i) + depth / 2) / depth);
    uv.needsUpdate = true;
    return geo;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key is the slab's identity
  }, [key]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry;
}
