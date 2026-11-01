/**
 * Sockel on one face in Väggdetaljer: the room's skirting is a room property
 * (Golvdetaljer); a face only says "no skirting here" — behind a cabinet run,
 * along a sliding wardrobe. Shown when the room on that face has a skirting.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { roomTakeoff } from '../editor/takeoff/roomTakeoff';
import { getAdminDefaults } from '../canvas/constants';
import { useEditorUiStore } from '../editor/state/uiStore';
import { skirtingColor, skirtingOf } from '../editor/geometry/roomSurfaces';
import type { WallSideKey } from '../editor/geometry/wallSides';
import { Choice, Row } from './panelParts';
import { useSkirtingWords } from './SkirtingRow';

/**
 * The room with a skirting whose outline runs along this face: read from the
 * takeoff (the same faces the skirting is counted on), so a long wall shared
 * by a small kitchen and a bathroom still finds the kitchen on its side.
 */
function skirtingRoomOn(wall: FloorMapShape, side: WallSideKey, shapes: FloorMapShape[], beside: FloorMapShape | null): FloorMapShape | null {
  if (beside && skirtingOf(beside)) return beside;
  const rooms = shapes.filter((s) => s.type === 'room' && skirtingOf(s) && (!wall.planId || !s.planId || s.planId === wall.planId));
  return (
    rooms.find((r) => roomTakeoff(r, shapes, getAdminDefaults().wallHeightMM).faces.some((f) => f.wallId === wall.id && f.side === side)) ?? null
  );
}

export function WallSkirtingRow({
  wall,
  side,
  room: beside,
  shapes,
  disabled,
  open,
  onToggle,
  onNoSkirting,
}: {
  wall: FloorMapShape;
  side: WallSideKey;
  room: FloorMapShape | null;
  shapes: FloorMapShape[];
  disabled: boolean;
  open: boolean;
  onToggle: (id: string) => void;
  onNoSkirting: (none: boolean) => void;
}) {
  const { t } = useTranslation();
  const words = useSkirtingWords();
  const room = useMemo(() => skirtingRoomOn(wall, side, shapes, beside), [wall, side, shapes, beside]);
  const skirting = skirtingOf(room);
  if (!skirting || !room) return null;
  const none = !!wall.sides?.[side]?.noSkirting;
  const id = `wall-${side}-skirting`;

  return (
    <Row
      id={id}
      // On a face the plan names after another room, the row says whose skirting it is.
      label={room.id === beside?.id ? t('wallDetails.skirting', 'Golvlist') : t('wallDetails.skirtingIn', 'Golvlist i {{room}}', { room: room.name?.trim() || t('floorDetails.unnamed', 'Rum utan namn') })}
      value={none ? t('wallDetails.noSkirtingHere', 'ingen här') : words(skirting)}
      unset={none}
      swatch={none ? null : skirtingColor(skirting)}
      open={open}
      onToggle={onToggle}
    >
      <Choice
        label={t('wallDetails.skirtingLabel', 'Golvlist längs den här väggen')}
        options={[
          { value: 'yes', label: t('wallDetails.skirtingYes', 'Som i rummet') },
          { value: 'none', label: t('wallDetails.skirtingNone', 'Ingen golvlist här') },
        ]}
        value={none ? 'none' : 'yes'}
        onPick={(v) => onNoSkirting(v === 'none')}
        disabled={disabled}
        testPrefix={`${id}`}
      />
      <p className="mt-2 text-[11px] text-gray-500">
        {t('wallDetails.skirtingHint', 'Till exempel bakom en skåprad eller vid en skjutdörr. Mängden räknas om direkt.')}
      </p>
      <button
        type="button"
        onClick={() => useEditorUiStore.getState().setRoomPanelId(room.id, null, 'room-skirting')}
        className="mt-1.5 text-xs text-gray-600 underline hover:text-gray-900"
        data-testid={`${id}-room`}
      >
        {t('wallDetails.skirtingRoom', 'Ändra höjd, sort och kulör för hela rummet')}
      </button>
    </Row>
  );
}
