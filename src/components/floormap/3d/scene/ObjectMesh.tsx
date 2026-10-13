/**
 * ObjectMesh - Renders a placed library object as a box, or a drawn custom
 * object (L-shaped sofa, corner desk) as its outline extruded to its height.
 *
 * Footprint (width × depth) and rotation come from the plan, height and
 * elevation from the object (wall-mounted cabinets float at their elevation),
 * colour from the user's pick when there is one — otherwise the plan's tone
 * (built in) or paper (loose furniture), with the architect's ink on the
 * edges so the model reads like the drawing.
 */

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import type { SceneObject } from '../utils/sceneObjects';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';
import { wasDrag } from './clickSlop';
import { frontTexture, hasFront } from './frontTexture';

const SELECTED_INK = '#2563eb';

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

/** The wall view's front on the box's +z face (the face toward the room), keyed by what it draws. */
function useFront(object: SceneObject): THREE.CanvasTexture | null {
  const { spec, grammarCtx, width, height, color, footprint } = object;
  const key = spec && !footprint && hasFront(spec) ? JSON.stringify([spec, grammarCtx, Math.round(width), Math.round(height), color]) : '';
  const texture = useMemo(
    () => (key && spec && grammarCtx ? frontTexture(spec, width, height, grammarCtx, color) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key is the drawing's identity
    [key]
  );
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

export function ObjectMesh({ object, isSelected, onClick, onDoubleClick }: ObjectMeshProps) {
  const { centerX, centerY, width, depth, height, bottom, rotationDeg, color, surface, footprint } = object;
  const extruded = useFootprintGeometry(footprint, height);
  const front = useFront(object);

  const face = (attach?: string, map?: THREE.Texture | null) => (
    <meshStandardMaterial
      key={attach ?? 'all'}
      attach={attach ?? 'material'}
      color={map ? '#ffffff' : color ?? OBJECT_STYLE[surface]}
      map={map ?? null}
      roughness={0.85}
      metalness={0}
      // Faces step back a hair so the ink edges never flicker into them.
      polygonOffset
      polygonOffsetFactor={1}
      polygonOffsetUnits={1}
    />
  );
  // Box faces: +x, −x, +y, −y, +z (front, toward the room), −z.
  const material = (
    <>
      {front ? [0, 1, 2, 3, 4, 5].map((i) => face(`material-${i}`, i === 4 ? front : null)) : face()}
      <Edges threshold={20} color={isSelected ? SELECTED_INK : OBJECT_STYLE.ink} />
    </>
  );
  const common = {
    rotation: [0, (-rotationDeg * Math.PI) / 180, 0] as [number, number, number],
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (!wasDrag(e)) onClick?.();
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
