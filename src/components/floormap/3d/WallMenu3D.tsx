/**
 * Right-click on a wall in 3D (En meny, tre vyer § 5, 2 dec): the click lands on one face, so the menu is about
 * that face. Its colour first, as Utseende is first for an object, then the wall's rows from the one list the plan and
 * the wall view draw too (editor/menu/menuSpec).
 */
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type * as THREE from 'three';
import { useFloorMapStore } from '../store';
import { sideFinish, wallFaceColor, type WallSideKey } from '../editor/geometry/wallSides';
import { PaintSwatches } from '../editor/objects/PaintSwatches';
import { MenuRows } from '../editor/menu/MenuRows';
import { useEditorUiStore } from '../editor/state/uiStore';
import { paintWallSide } from '../utils/wallLook';
import { isGlassWall } from '../utils/wallGlass';
import { faceRoomAt, planPointAt } from './wallFace';

const WIDTH = 300;

export interface WallMenuAt {
  wallId: string;
  side: WallSideKey;
  /** Where along the wall the click was, 0 at its start. */
  t: number;
  /** The spot in the scene, for "Titta närmare". */
  at: THREE.Vector3;
  x: number;
  y: number;
}

export function WallMenu3D({ menu, onClose }: { menu: WallMenuAt; onClose: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const wall = shapes.find((s) => s.id === menu.wallId && s.type === 'wall');

  const face = useMemo(() => {
    if (!wall) return null;
    const { room, roomId } = faceRoomAt(wall, menu.side, menu.t, shapes, planId);
    return { room, roomId, point: planPointAt(wall, menu.side, menu.t) };
  }, [wall, shapes, planId, menu.side, menu.t]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Esc closes the menu and nothing else: the scene's Esc would let go of the selection or the möbelvy too.
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  if (!wall || !face) return null;
  const roomName = face.room?.name?.trim();
  const finish = sideFinish(wall, menu.side, face.roomId);
  const own = finish?.color ?? null;
  const shown = wallFaceColor(wall, menu.side, face.room)?.toLowerCase() ?? null;
  const paintable = !isGlassWall(wall) && !wall.locked;
  const top = Math.max(8, Math.min(menu.y, window.innerHeight - 360));

  const paint = (hex: string | null, spec: Parameters<typeof paintWallSide>[3]) => {
    const fresh = useFloorMapStore.getState().shapes.find((s) => s.id === wall.id);
    if (!fresh) return;
    // A common swatch keeps the code the face carries, as Väggdetaljer's swatches do; a project colour brings its own.
    // "Samma som resten av rummet" clears the code too, or the label would go on naming the old colour.
    const code = hex === null ? null : (spec ?? sideFinish(fresh, menu.side, face.roomId)?.paint ?? null);
    paintWallSide(fresh, menu.side, hex, code, face.roomId);
  };

  // Utseende for a wall in 3D is the face clicked: its colour, as Utseende is first for an object.
  const appearance = paintable && (
    <div className="px-1 pb-1.5 pt-0.5" data-testid="wall-side-paint-menu">
      <PaintSwatches
        current={shown}
        onPick={paint}
        testId="wall-side-swatch"
        wall
        onMore={() => {
          useEditorUiStore.getState().setWallDetailsId(wall.id, menu.side ?? null, face.roomId ?? null);
          onClose();
        }}
      />
      {own && (
        <button
          type="button"
          data-testid="wall-side-room-colour"
          onClick={() => paint(null, null)}
          className="mt-1.5 px-1 text-[11px] text-gray-500 underline-offset-2 hover:underline"
        >
          {t('floormap.wallMenu.roomColour', 'Samma som resten av rummet')}
        </button>
      )}
    </div>
  );

  return (
    <div
      ref={ref}
      data-testid="3d-wall-menu"
      className="fixed z-[120] overflow-y-auto rounded-lg border bg-white p-1 shadow-xl [&_button]:whitespace-nowrap"
      style={{
        left: Math.min(menu.x, window.innerWidth - WIDTH - 8),
        top,
        width: WIDTH,
        maxHeight: window.innerHeight - top - 8,
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <p className="truncate px-2 pb-0.5 pt-1 text-[10px] font-medium uppercase tracking-wide text-gray-400">
        {roomName
          ? t('floormap.wallMenu.title', 'Väggen mot {{room}}', {
              room: roomName,
            })
          : t('floormap.instructions.wall', 'Vägg')}
      </p>
      <MenuRows
        view="3d"
        selected={[wall]}
        wallAt={{ wallId: wall.id, t: menu.t, side: menu.side }}
        worldAt={face.point}
        faceRoom={face}
        lookAt={menu.at}
        appearance={appearance}
        onClose={onClose}
      />
    </div>
  );
}
