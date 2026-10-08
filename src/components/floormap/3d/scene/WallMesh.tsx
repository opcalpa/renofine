/**
 * WallMesh - Renders a wall as 3D geometry
 *
 * The wall is drawn as solid pieces around its openings (doors full height,
 * windows above the sill), with each long face in the wall colour of the room
 * on that side.
 */

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { FloorMapShape } from '../../types';
import { getWallGeometry } from '../utils/geometryBuilder';
import type { WallRenderData } from '../utils/sceneModel';

interface WallMeshProps {
  wall: FloorMapShape;
  renderData?: WallRenderData;
  isSelected?: boolean;
  onClick?: () => void;
}

const EDGE_COLOR = '#d9d5cf';
const SELECTED_COLOR = '#64B5F6';

export function WallMesh({ wall, renderData, isSelected, onClick }: WallMeshProps) {
  const geometry = useMemo(() => getWallGeometry(wall), [wall]);
  const frontColor = renderData?.frontColor;
  const backColor = renderData?.backColor;

  // BoxGeometry face order: +x, -x, +y, -y, +z, -z. Local +z is the wall's
  // normal side (rotation [0, -angle, 0] maps it to plan (-uy, ux)).
  const materials = useMemo(() => {
    const make = (color: string) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 });
    if (isSelected) {
      const selected = make(SELECTED_COLOR);
      return [selected, selected, selected, selected, selected, selected];
    }
    const edge = make(EDGE_COLOR);
    const front = make(frontColor ?? '#f3f1ed');
    const back = make(backColor ?? '#f3f1ed');
    return [edge, edge, edge, edge, front, back];
  }, [frontColor, backColor, isSelected]);

  useEffect(() => () => new Set(materials).forEach((m) => m.dispose()), [materials]);

  if (!geometry) return null;
  const { length, height, thickness, centerX, centerZ, angle } = geometry;
  const pieces = renderData?.pieces ?? [{ start: 0, end: length, bottom: 0, top: height }];

  return (
    <group
      position={[centerX, 0, centerZ]}
      rotation={[0, -angle, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
    >
      {pieces.map((piece) => (
        <mesh
          key={`${piece.start}-${piece.bottom}`}
          position={[(piece.start + piece.end) / 2 - length / 2, (piece.bottom + piece.top) / 2, 0]}
          material={materials}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[piece.end - piece.start, piece.top - piece.bottom, thickness]} />
        </mesh>
      ))}
    </group>
  );
}
