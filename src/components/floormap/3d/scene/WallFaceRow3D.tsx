/**
 * The face's part of the wall's row in 3D (dom 9 dec D3): which room the click looked into, how long that room's part
 * of the face is, its colour, and Detaljer. The colour opens the same choice as a right-click on the face, and writes
 * the same place: the room's part of a face two rooms share.
 */
import { useTranslation } from 'react-i18next';
import { PanelRight } from 'lucide-react';
import type { FloorMapShape } from '../../types';
import { wallFaceColor } from '../../editor/geometry/wallSides';
import { NEUTRAL_WALL } from '../utils/sceneModel';
import { useEditorUiStore } from '../../editor/state/uiStore';
import { isGlassWall } from '../../utils/wallGlass';
import type { useWallFace } from '../hooks/useWallFace';

interface Props {
  wall: FloorMapShape;
  face: NonNullable<ReturnType<typeof useWallFace>>;
  /** The wall's length in mm, for the room's part of it. */
  lengthMM: number;
  /** Opens the face's colour menu at a point on the screen, as a right-click on the face there. */
  onFaceMenu: (x: number, y: number) => void;
}

const fmt = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

export function WallFaceRow3D({ wall, face, lengthMM, onFaceMenu }: Props) {
  const { t } = useTranslation();
  const room = face.room;
  const name = room?.name?.trim();
  const part = face.to - face.from < 0.999 ? (face.to - face.from) * lengthMM : null;
  const shown = wallFaceColor(wall, face.side, room) ?? NEUTRAL_WALL;
  const paintable = !isGlassWall(wall) && !wall.locked && !!room;
  return (
    <>
      <span className="mx-1 h-5 w-px bg-gray-200" />
      {name && (
        <span data-testid="3d-wall-face-room" className="px-1.5 text-[12px] text-gray-600">
          {t('floormap.wallFace.toward', 'mot {{room}}', { room: name })}
          {part !== null && <span className="tabular-nums text-gray-400"> · {fmt(part)} mm</span>}
        </span>
      )}
      {paintable && (
        <button
          type="button"
          data-testid="3d-wall-face-colour"
          title={t('floormap.wallFace.colour', 'Kulör på väggen mot {{room}}', { room: name })}
          className="flex h-7 w-7 items-center justify-center rounded hover:bg-gray-100"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            onFaceMenu(r.left, r.bottom + 4);
          }}
        >
          <span className="h-3.5 w-3.5 rounded-full border border-gray-300" style={{ background: shown }} />
        </button>
      )}
      <button
        type="button"
        data-testid="3d-wall-face-details"
        title={t('floormap.wallFace.details', 'Väggdetaljer (dubbelklick)')}
        className="flex h-7 items-center gap-1 rounded px-1.5 text-gray-600 hover:bg-gray-100 hover:text-gray-900"
        onClick={() => useEditorUiStore.getState().setWallDetailsId(wall.id, face.side, face.roomId ?? room?.id ?? null)}
      >
        <PanelRight className="h-4 w-4" />
        {t('floormap.wallFace.detailsButton', 'Detaljer')}
      </button>
    </>
  );
}
