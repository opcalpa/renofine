/**
 * Sockel on one face in Väggdetaljer: the room's skirting is a room property
 * (Golvdetaljer); a face only says "no skirting here" — behind a cabinet run,
 * along a sliding wardrobe. Shown when the room on that face has a skirting.
 */

import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useEditorUiStore } from '../editor/state/uiStore';
import { skirtingColor, skirtingOf } from '../editor/geometry/roomSurfaces';
import type { WallSideKey } from '../editor/geometry/wallSides';
import { Choice, Row } from './panelParts';
import { useSkirtingWords } from './SkirtingRow';

export function WallSkirtingRow({
  wall,
  side,
  room,
  disabled,
  open,
  onToggle,
  onNoSkirting,
}: {
  wall: FloorMapShape;
  side: WallSideKey;
  room: FloorMapShape | null;
  disabled: boolean;
  open: boolean;
  onToggle: (id: string) => void;
  onNoSkirting: (none: boolean) => void;
}) {
  const { t } = useTranslation();
  const words = useSkirtingWords();
  const skirting = skirtingOf(room);
  if (!skirting || !room) return null;
  const none = !!wall.sides?.[side]?.noSkirting;
  const id = `wall-${side}-skirting`;

  return (
    <Row
      id={id}
      label={t('wallDetails.skirting', 'Sockel')}
      value={none ? t('wallDetails.noSkirtingHere', 'ingen här') : words(skirting)}
      unset={none}
      swatch={none ? null : skirtingColor(skirting)}
      open={open}
      onToggle={onToggle}
    >
      <Choice
        label={t('wallDetails.skirtingLabel', 'Sockel längs den här väggen')}
        options={[
          { value: 'yes', label: t('wallDetails.skirtingYes', 'Som i rummet') },
          { value: 'none', label: t('wallDetails.skirtingNone', 'Ingen sockel här') },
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
