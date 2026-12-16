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
 *
 * A wall past several rooms says "· 3 rum" and names them on hover (Carl 16 dec: the full list made the row two
 * lines wide).
 */

import { useTranslation } from 'react-i18next';
import type { FloorMapShape, LineCoordinates } from '../types';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { roomsBesideWall, type WallSideKey } from './geometry/wallSides';
import { wallLengthReadout, wallLengthText } from './geometry/wallLengthReadout';
import { listNames, wallRoomNames } from './geometry/wallSplit';

export function WallLengthButton({ wall, room }: { wall: FloorMapShape; room?: FloorMapShape | null }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const inside = useFloorMapStore((s) => s.projectSettings.dimensionReference) === 'inside';
  const c = wall.coordinates as LineCoordinates;
  if (typeof c?.x1 !== 'number') return null;
  const beside = roomsBesideWall(wall, shapes, wall.planId ?? null);
  const ownSide: WallSideKey | null = room && beside.back?.id === room.id ? 'back' : room && beside.front?.id === room.id ? 'front' : null;
  const face: WallSideKey | null = inside ? (ownSide ?? (beside.front ? 'front' : beside.back ? 'back' : null)) : null;
  // The same words as Väggdetaljer: which side, or "väggmitt" (Cowork F807: "Längd 2 967" said neither).
  const readout = wallLengthReadout(shapes, wall, inside ? 'inside' : 'centre', room?.id ?? null);
  if (!readout) return null;
  // A wall past several rooms says so before its type or thickness is changed (blind review 1 nov).
  const along = wallRoomNames(wall, shapes, wall.planId ?? null);
  return (
    <button
      type="button"
      data-testid="selection-wall-length"
      onClick={() => useEditorUiStore.getState().setWallLengthEditId(wall.id, face)}
      title={t('wallLengthButton.title', 'Skriv väggens riktiga längd. Där kan du också skala om hela planen om allt blev ritat i fel skala.')}
      className="flex h-8 items-center gap-1 rounded-md px-2 text-xs text-gray-600 tabular-nums transition-colors hover:bg-gray-100 hover:text-gray-900"
    >
      {t('wallLengthButton.label', 'Längd')} <span className="text-gray-900">{wallLengthText(readout, t)}</span>
      {along.length > 1 && (
        // "· 3 rum", the names on hover: the warning stays, the list no longer widens the row (Carl 16 dec).
        <span
          className="text-gray-500"
          data-testid="selection-wall-rooms"
          title={t('wallLengthButton.along', 'går mot {{rooms}}', { rooms: listNames(along, t('common.and', 'och')) })}
        >
          · {t('wallLengthButton.roomCount', '{{count}} rum', { count: along.length })}
        </span>
      )}
    </button>
  );
}
