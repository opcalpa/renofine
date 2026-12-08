/**
 * The rooms' ceilings, one per room at the height its walls give it, in the
 * ceiling's colour. Walking round they close the room and a click on one
 * opens the ceiling rows of the room panel. From above (orbit) a ceiling
 * would cover everything, so it is drawn only when "Visa tak" is on; hidden
 * it still casts its shadow, so the sun reaches the floor through the
 * windows and not through the roof.
 */

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { ceilingColor, ceilingLineMM } from '../../editor/geometry/roomSurfaces';
import { roomDrawnMetrics } from '../../editor/sync/roomDrawnMetrics';
import { getAdminDefaults } from '../../canvas/constants';
import { useEditorUiStore } from '../../editor/state/uiStore';
import { wasDrag } from './clickSlop';
import { pointInPolygon } from '../../utils/roomItemLink';

/** shown: seen from below (walking) · fromAbove: seen from above ("Visa tak" in orbit) · hidden: shadow only. */
export type CeilingLook = 'shown' | 'fromAbove' | 'hidden';

const noRaycast = () => null;

function CeilingPlate({ room, heightMM, look, onOpen }: { room: FloorMapShape; heightMM: number; look: CeilingLook; onOpen: () => void }) {
  // Seen from above ("Visa tak" in orbit) the plate faces up and takes the sun; otherwise it faces down into the room.
  const up = look === 'fromAbove';
  const shape = useMemo(() => {
    const pts = (room.coordinates as PolygonCoordinates)?.points;
    if (!pts || pts.length < 3) return null;
    // +90° about X maps (x, y, 0) → (x, 0, y), face down; −90° maps (x, −y, 0) → (x, 0, y), face up (as the floor).
    const k = up ? -1 : 1;
    const s = new THREE.Shape();
    s.moveTo(pts[0].x, k * pts[0].y);
    for (let i = 1; i < pts.length; i++) s.lineTo(pts[i].x, k * pts[i].y);
    s.closePath();
    return s;
  }, [room.coordinates, up]);
  if (!shape) return null;
  const hidden = look === 'hidden';
  const color = ceilingColor(room);
  return (
    <mesh
      rotation={[(up ? -1 : 1) * (Math.PI / 2), 0, 0]}
      position={[0, heightMM - 2, 0]}
      castShadow
      // Hidden it must not catch the clicks meant for the floor under it.
      raycast={hidden ? noRaycast : THREE.Mesh.prototype.raycast}
      onClick={(e) => {
        if (e.intersections[0]?.object !== e.eventObject) return;
        e.stopPropagation();
        if (!wasDrag(e)) onOpen();
      }}
    >
      <shapeGeometry args={[shape]} />
      {/* Keyed by the look: a new material, so the side and the writes take effect at once. */}
      <meshStandardMaterial
        key={look}
        color={color}
        // Under a ceiling only the room's bounce light reaches it: a little of its own colour keeps the chosen tone readable.
        emissive={color}
        emissiveIntensity={up ? 0 : 0.5}
        roughness={0.95}
        side={THREE.FrontSide}
        shadowSide={THREE.DoubleSide}
        colorWrite={!hidden}
        depthWrite={!hidden}
      />
    </mesh>
  );
}

/**
 * Taklinjen (dom 8 dec § 4): the ceiling's colour a strip down each wall of the room, just off the wall's inside so it
 * never flickers into it. The room's outline runs along the walls' insides; each edge gets its strip facing the room.
 */
function CeilingLineStrips({ room, heightMM, lineMM }: { room: FloorMapShape; heightMM: number; lineMM: number }) {
  const strips = useMemo(() => {
    const pts = (room.coordinates as PolygonCoordinates)?.points;
    if (!pts || pts.length < 3) return [];
    return pts.flatMap((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1) return [];
      // Inward: the side of the edge where the room is.
      const left = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const inside = pointInPolygon({ x: mid.x + left.x * 20, y: mid.y + left.y * 20 }, pts);
      const n = inside ? left : { x: -left.x, y: -left.y };
      return [{ x: (a.x + b.x) / 2 + n.x * 2, z: (a.y + b.y) / 2 + n.y * 2, len, turn: Math.atan2(n.x, n.y) }];
    });
  }, [room.coordinates]);
  const color = ceilingColor(room);
  return (
    <>
      {strips.map((s, i) => (
        <mesh key={i} position={[s.x, heightMM - lineMM / 2, s.z]} rotation={[0, s.turn, 0]} raycast={noRaycast}>
          <planeGeometry args={[s.len, lineMM]} />
          <meshStandardMaterial color={color} roughness={0.95} emissive={color} emissiveIntensity={0.15} />
        </mesh>
      ))}
    </>
  );
}

/** `rooms` are the scene's (mm); heights are read from the plan's walls, per room. */
export function Ceiling3D({ rooms, look, fallbackHeightMM }: { rooms: FloorMapShape[]; look: CeilingLook; fallbackHeightMM: number }) {
  const shapes = useFloorMapStore((s) => s.shapes);
  const heights = useMemo(() => {
    const byId = new Map<string, number>();
    for (const r of rooms) {
      const planRoom = shapes.find((s) => s.id === r.id);
      byId.set(r.id, (planRoom && roomDrawnMetrics(planRoom, shapes, getAdminDefaults().wallHeightMM).ceilingHeightMm) || fallbackHeightMM);
    }
    return byId;
  }, [rooms, shapes, fallbackHeightMM]);

  // Dev-only: which ceilings were built and how, for e2e.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __rf3dSurfaces?: Record<string, unknown> };
    w.__rf3dSurfaces = {
      ...w.__rf3dSurfaces,
      ceilings: rooms.map((r) => ({ roomId: r.id, color: ceilingColor(r), heightMm: heights.get(r.id) ?? fallbackHeightMM, look })),
    };
  }, [rooms, heights, look, fallbackHeightMM]);

  const open = (roomId: string) => {
    useFloorMapStore.getState().setSelectedShapeId(roomId);
    useEditorUiStore.getState().setRoomPanelId(roomId, null, 'ceiling-paint');
  };

  return (
    <>
      {rooms.map((room) => (
        <group key={`ceiling-${room.id}`}>
          <CeilingPlate room={room} heightMM={heights.get(room.id) ?? fallbackHeightMM} look={look} onOpen={() => open(room.id)} />
          {ceilingLineMM(room) > 0 && <CeilingLineStrips room={room} heightMM={heights.get(room.id) ?? fallbackHeightMM} lineMM={ceilingLineMM(room)} />}
        </group>
      ))}
    </>
  );
}
