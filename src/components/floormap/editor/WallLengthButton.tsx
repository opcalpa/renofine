/**
 * In a selected wall's bar: its length, as the drawing writes it. A click
 * opens the same length box as a click on the figure on the wall, where a
 * typed length moves the wall, or rescales the whole plan when the whole plan
 * is in the wrong scale (blind review 22 okt: the bar had thickness and height
 * but no length, and nothing led to the rescale).
 *
 * A wall between two rooms is read from the room the bar works in (`room`, the
 * one "Visa väggvy" opens): its side first, the other side named after its
 * room. "Längd 3 000 / 3 200" left the reader guessing which was which (våg 4).
 */

import { useTranslation } from 'react-i18next';
import type { FloorMapShape, LineCoordinates } from '../types';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { worldToMm } from './core/units';
import { wallFaceLengthMm } from './geometry/faceLength';
import { roomsBesideWall, type WallSideKey } from './geometry/wallSides';

export function WallLengthButton({ wall, room }: { wall: FloorMapShape; room?: FloorMapShape | null }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const inside = useFloorMapStore((s) => s.projectSettings.dimensionReference) === 'inside';
  const c = wall.coordinates as LineCoordinates;
  if (typeof c?.x1 !== 'number') return null;
  const beside = roomsBesideWall(wall, shapes, wall.planId ?? null);
  const ownSide: WallSideKey | null = room && beside.back?.id === room.id ? 'back' : room && beside.front?.id === room.id ? 'front' : null;
  const face: WallSideKey | null = inside ? (ownSide ?? (beside.front ? 'front' : beside.back ? 'back' : null)) : null;
  const mm = (face && wallFaceLengthMm(shapes, wall.id, face)) || Math.round(worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1)));
  // The other side, when a room lies there too and it reads differently: named after that room.
  const otherFace: WallSideKey | null = face === 'front' ? 'back' : face === 'back' ? 'front' : null;
  const otherRoom = otherFace ? beside[otherFace] : null;
  const other = inside && otherFace && otherRoom ? wallFaceLengthMm(shapes, wall.id, otherFace) : null;
  const fmt = (v: number) => v.toLocaleString('sv-SE');
  return (
    <button
      type="button"
      data-testid="selection-wall-length"
      onClick={() => useEditorUiStore.getState().setWallLengthEditId(wall.id, face)}
      title={t('wallLengthButton.title', 'Skriv väggens riktiga längd. Där kan du också skala om hela planen om allt blev ritat i fel skala.')}
      className="flex h-8 items-center gap-1 rounded-md px-2 text-xs text-gray-600 tabular-nums transition-colors hover:bg-gray-100 hover:text-gray-900"
    >
      {t('wallLengthButton.label', 'Längd')} <span className="text-gray-900">{fmt(mm)}</span> mm
      {other && other !== mm && otherRoom && (
        <span className="text-gray-500" data-testid="selection-wall-length-other">
          · {t('wallLengthButton.toward', 'mot {{room}}', { room: otherRoom.name || t('wallLengthButton.otherRoom', 'rummet bredvid') })} {fmt(other)}
        </span>
      )}
    </button>
  );
}
