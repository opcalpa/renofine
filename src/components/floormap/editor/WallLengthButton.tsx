/**
 * In a selected wall's bar: its length, as the drawing writes it. A click
 * opens the same length box as a click on the figure on the wall, where a
 * typed length moves the wall, or rescales the whole plan when the whole plan
 * is in the wrong scale (blind review 22 okt: the bar had thickness and height
 * but no length, and nothing led to the rescale).
 */

import { useTranslation } from 'react-i18next';
import type { FloorMapShape, LineCoordinates } from '../types';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { worldToMm } from './core/units';
import { wallFaceLengthMm } from './geometry/faceLength';
import { roomsBesideWall } from './geometry/wallSides';

export function WallLengthButton({ wall }: { wall: FloorMapShape }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const inside = useFloorMapStore((s) => s.projectSettings.dimensionReference) === 'inside';
  const c = wall.coordinates as LineCoordinates;
  if (typeof c?.x1 !== 'number') return null;
  const beside = roomsBesideWall(wall, shapes, wall.planId ?? null);
  const face = inside ? (beside.front ? 'front' : beside.back ? 'back' : null) : null;
  const mm = (face && wallFaceLengthMm(shapes, wall.id, face)) || Math.round(worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1)));
  // A wall between two rooms has a length on each side; the plan writes both, so the bar does too.
  const other = inside && beside.front && beside.back ? wallFaceLengthMm(shapes, wall.id, 'back') : null;
  const shown = other && other !== mm ? `${mm.toLocaleString('sv-SE')} / ${other.toLocaleString('sv-SE')}` : mm.toLocaleString('sv-SE');
  return (
    <button
      type="button"
      data-testid="selection-wall-length"
      onClick={() => useEditorUiStore.getState().setWallLengthEditId(wall.id, face)}
      title={t('wallLengthButton.title', 'Skriv väggens riktiga längd. Där kan du också skala om hela planen om allt blev ritat i fel skala.')}
      className="flex h-8 items-center gap-1 rounded-md px-2 text-xs text-gray-600 tabular-nums transition-colors hover:bg-gray-100 hover:text-gray-900"
    >
      {t('wallLengthButton.label', 'Längd')} <span className="text-gray-900">{shown}</span> mm
    </button>
  );
}
