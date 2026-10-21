/**
 * The rooms' skirting in 3D: thin boards in the skirting's colour along the
 * wall faces, broken at doors, at units with their own plinth and where a
 * face is set to "no skirting here" — the runs the takeoff counts and the
 * wall view draws. A double-click opens Golvdetaljer on the skirting row.
 */

import { useEffect, useMemo } from 'react';
import { useFloorMapStore } from '../../store';
import { roomTakeoff } from '../../editor/takeoff/roomTakeoff';
import { getAdminDefaults } from '../../canvas/constants';
import { skirtingColor, skirtingOf } from '../../editor/geometry/roomSurfaces';
import { useEditorUiStore } from '../../editor/state/uiStore';
import { skirtingBoards, type SkirtingBoard } from '../utils/sceneSkirting';
import { wasDrag } from './clickSlop';

interface RoomBoards {
  roomId: string;
  color: string;
  boards: SkirtingBoard[];
}

export function Skirting3D({ planId }: { planId: string | null }) {
  const shapes = useFloorMapStore((s) => s.shapes);
  const pixelsPerMm = useFloorMapStore((s) => s.scaleSettings.pixelsPerMm);
  const rooms: RoomBoards[] = useMemo(() => {
    const onPlan = (s: { planId?: string }) => !planId || !s.planId || s.planId === planId;
    const walls = shapes.filter((s) => s.type === 'wall' && onPlan(s));
    return shapes
      .filter((s) => s.type === 'room' && onPlan(s))
      .flatMap((room) => {
        const skirting = skirtingOf(room);
        if (!skirting) return [];
        const faces = roomTakeoff(room, shapes, getAdminDefaults().wallHeightMM).faces;
        return [{ roomId: room.id, color: skirtingColor(skirting), boards: skirtingBoards(faces, walls, skirting, pixelsPerMm) }];
      });
  }, [shapes, planId, pixelsPerMm]);

  // Dev-only: what was built, for e2e (a screenshot cannot say how long the boards are).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __rf3dSurfaces?: Record<string, unknown> };
    w.__rf3dSurfaces = {
      ...w.__rf3dSurfaces,
      skirting: rooms.map((r) => ({
        roomId: r.roomId,
        color: r.color,
        boards: r.boards.length,
        lengthMm: Math.round(r.boards.reduce((n, b) => n + b.length, 0)),
        heightMm: r.boards[0]?.height ?? 0,
      })),
    };
  }, [rooms]);

  const open = (roomId: string) => {
    useFloorMapStore.getState().setSelectedShapeId(roomId);
    useEditorUiStore.getState().setRoomPanelId(roomId, null, 'room-skirting');
  };

  return (
    <>
      {rooms.flatMap((r) =>
        r.boards.map((b, i) => (
          <mesh
            key={`${r.roomId}-${i}`}
            position={[b.x, b.height / 2 + 1, b.z]}
            rotation={[0, b.rotY, 0]}
            castShadow
            receiveShadow
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => {
              if (e.intersections[0]?.object !== e.eventObject) return;
              e.stopPropagation();
              if (!wasDrag(e)) open(r.roomId);
            }}
          >
            <boxGeometry args={[b.length, b.height, b.thickness]} />
            {/* No ink edges: on a 70 mm board they read as one dark line; a little of its own colour keeps it white in the wall's shade. */}
            <meshStandardMaterial color={r.color} emissive={r.color} emissiveIntensity={0.35} roughness={0.6} />
          </mesh>
        ))
      )}
    </>
  );
}
