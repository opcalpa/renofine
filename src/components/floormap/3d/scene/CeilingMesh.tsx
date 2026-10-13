/**
 * A room's ceiling: seen from inside (walking round, or under a cut-down
 * wall) it closes the room, so it reads as a room and not a box open to the
 * sky. It faces down only — from above it is not drawn and the plan stays in
 * view — but it casts its shadow both ways, so the sun reaches the floor
 * through the windows and not through the roof.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import type { FloorMapShape, PolygonCoordinates } from '../../types';

const CEILING = '#f6f4ef';

export function CeilingMesh({ room, heightMM }: { room: FloorMapShape; heightMM: number }) {
  const shape = useMemo(() => {
    const pts = (room.coordinates as PolygonCoordinates)?.points;
    if (!pts || pts.length < 3) return null;
    // +90° about X maps (x, y, 0) → (x, 0, y): the plan's own y, and the face turned down.
    const s = new THREE.Shape();
    s.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) s.lineTo(pts[i].x, pts[i].y);
    s.closePath();
    return s;
  }, [room.coordinates]);

  if (!shape) return null;
  return (
    <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, heightMM - 2, 0]} castShadow raycast={() => null}>
      <shapeGeometry args={[shape]} />
      <meshStandardMaterial color={CEILING} roughness={0.95} side={THREE.FrontSide} shadowSide={THREE.DoubleSide} />
    </mesh>
  );
}
