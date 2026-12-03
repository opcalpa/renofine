/**
 * Right-click on a wall in 3D (En meny, tre vyer § 5, 2 dec): the click lands on one face, so the menu is about
 * that face. Its colour first, as Utseende is first for an object, then what the plan's wall menu offers that a
 * 3D view can do: Väggdetaljer, Väggvy, Rivs/Nytt, Dela väggen här, Titta närmare, Radera.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type * as THREE from 'three';
import { AppWindow, DoorOpen, Eye, PanelTop, Scissors, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from '../editor/state/uiStore';
import { execute } from '../editor/core/commands';
import { sideFinish, type WallSideKey } from '../editor/geometry/wallSides';
import { handCutAt, wallPartAt } from '../editor/geometry/wallSplit';
import { splitWallByHand } from '../editor/wallHandCut';
import { PhaseMenuItems } from '../editor/PhaseQuickActions';
import { PaintSwatches } from '../editor/objects/PaintSwatches';
import { paintWallSide } from '../utils/wallLook';
import { isGlassWall } from '../utils/wallGlass';
import { useLookCloser } from './controls/lookCloser';
import { faceRoomAt, planPointAt } from './wallFace';
import { openingGhost } from './utils/openingGhost';
import { planWalls } from './utils/openingFace';

const ITEM_CLASS =
  'flex w-full items-center gap-2 whitespace-nowrap rounded-md px-2 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-40';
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
    const point = planPointAt(wall, menu.side, menu.t);
    return {
      room,
      roomId,
      part: point ? wallPartAt(wall, shapes, planId, point) : null,
      cut: point ? handCutAt(wall, shapes, planId, point) : null,
    };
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
  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };
  const roomName = face.room?.name?.trim();
  const finish = sideFinish(wall, menu.side, face.roomId);
  const own = finish?.color ?? null;
  const shown = (own ?? face.room?.wallSurfaceColor ?? null)?.toLowerCase() ?? null;
  const paintable = !isGlassWall(wall) && !wall.locked;
  const top = Math.max(8, Math.min(menu.y, window.innerHeight - 360));

  // Where the right-click was, in steps of 50 from the wall's start, as the tool sets it (dom 3 dec § 1.1).
  const insertAt = (kind: 'door' | 'window') => {
    const ghost = openingGhost(wall, kind, menu.t, false, { side: menu.side, walls: planWalls(wall) });
    if (!ghost) return;
    const placed = execute('opening.add', { wallId: wall.id, t: ghost.t, kind });
    if (placed) useFloorMapStore.getState().setSelectedShapeIds([placed.id]);
  };

  const paint = (hex: string | null, spec: Parameters<typeof paintWallSide>[3]) => {
    const fresh = useFloorMapStore.getState().shapes.find((s) => s.id === wall.id);
    if (!fresh) return;
    // A common swatch keeps the code the face carries, as Väggdetaljer's swatches do; a project colour brings its own.
    // "Samma som resten av rummet" clears the code too, or the label would go on naming the old colour.
    const code = hex === null ? null : (spec ?? sideFinish(fresh, menu.side, face.roomId)?.paint ?? null);
    paintWallSide(fresh, menu.side, hex, code, face.roomId);
  };

  return (
    <div
      ref={ref}
      data-testid="3d-wall-menu"
      className="fixed z-[120] overflow-y-auto rounded-lg border bg-white p-1 shadow-xl"
      style={{ left: Math.min(menu.x, window.innerWidth - WIDTH - 8), top, width: WIDTH, maxHeight: window.innerHeight - top - 8 }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <p className="truncate px-2 pb-0.5 pt-1 text-[10px] font-medium uppercase tracking-wide text-gray-400">
        {roomName ? t('floormap.wallMenu.title', 'Väggen mot {{room}}', { room: roomName }) : t('floormap.instructions.wall', 'Vägg')}
      </p>
      {paintable && (
        <div className="px-1 pb-1.5 pt-0.5" data-testid="wall-side-paint-menu">
          <p className="px-1 pb-1 text-[11px] text-gray-500">{t('floormap.wallMenu.paintSide', 'Kulör på den här sidan')}</p>
          <PaintSwatches current={shown} onPick={paint} testId="wall-side-swatch" />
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
          <div className="my-1 border-t border-gray-100" />
        </div>
      )}
      {!wall.locked && (
        <>
          <button className={ITEM_CLASS} data-testid="3d-wall-insert-door" onClick={run(() => insertAt('door'))}>
            <DoorOpen className="h-4 w-4" />
            {t('contextMenu.insertDoor', 'Sätt in en dörr här')}
          </button>
          <button className={ITEM_CLASS} data-testid="3d-wall-insert-window" onClick={run(() => insertAt('window'))}>
            <AppWindow className="h-4 w-4" />
            {t('contextMenu.insertWindow', 'Sätt in ett fönster här')}
          </button>
          <div className="my-1 h-px bg-gray-100" />
        </>
      )}
      <button
        className={ITEM_CLASS}
        data-testid="3d-wall-details"
        onClick={run(() => useEditorUiStore.getState().setWallDetailsId(wall.id, menu.side, face.roomId))}
      >
        <SlidersHorizontal className="h-4 w-4" />
        {t('floormap.wallMenu.details', 'Väggdetaljer')}
      </button>
      {face.room && (
        <button
          className={ITEM_CLASS}
          data-testid="3d-wall-view"
          onClick={run(() => useEditorUiStore.getState().setElevationRequest({ roomShapeId: face.room!.id, wallId: wall.id }))}
        >
          <PanelTop className="h-4 w-4" />
          {t('floormap.selection.wallView', 'Väggvy')}
        </button>
      )}
      <button className={ITEM_CLASS} data-testid="3d-wall-look-closer" onClick={run(() => useLookCloser.getState().lookAt(menu.at))}>
        <Eye className="h-4 w-4" />
        {t('floormap.wallMenu.lookCloser', 'Titta närmare (flytta vyn hit)')}
      </button>
      {!wall.locked && face.cut && 't' in face.cut && (
        <button className={ITEM_CLASS} data-testid="3d-split-wall" onClick={run(() => splitWallByHand(wall.id, (face.cut as { t: number }).t, menu.t))}>
          <Scissors className="h-4 w-4" />
          {face.cut.tee ? t('contextMenu.splitWallAtTee', 'Dela väggen här, vid tvärväggen') : t('contextMenu.splitWall', 'Dela väggen här')}
        </button>
      )}
      {!wall.locked && <PhaseMenuItems shapes={[wall]} part={face.part} itemClass={ITEM_CLASS} onDone={onClose} />}
      {!wall.locked && (
        <>
          <div className="my-1 h-px bg-gray-100" />
          <button
            className={`${ITEM_CLASS} text-red-600 hover:bg-red-50`}
            data-testid="3d-wall-delete"
            onClick={run(() => {
              execute('shape.delete', { ids: [wall.id] });
              useFloorMapStore.getState().clearSelection();
            })}
          >
            <Trash2 className="h-4 w-4" />
            {t('contextMenu.delete', 'Radera')}
            <span className="ml-auto text-[10px] uppercase text-gray-400">⌫</span>
          </button>
        </>
      )}
    </div>
  );
}
