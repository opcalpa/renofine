/**
 * Golvlist for several rooms at once (domen 8 dec § 1): "de här tre rummen" without the question. The same choices as
 * the room's own row (on/off, height, kind); what is picked is written into each room's own value in one undo step,
 * and each keeps its colour and shop link.
 */

import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { transaction } from '../editor/core/executor';
import { useFloorMapStore } from '../store';
import { DEFAULT_SKIRTING, SKIRTING_HEIGHTS_MM, SKIRTING_KINDS, chosenSkirting, type RoomSkirting } from '../editor/geometry/roomSurfaces';
import { writeSkirting } from '../utils/skirtingOffer';
import { Choice, Row } from './panelParts';
import { useSkirtingWords } from './SkirtingRow';

interface Props {
  rooms: FloorMapShape[];
  disabled: boolean;
  open: boolean;
  onToggle: (id: string) => void;
}

function common<T>(values: T[]): T | null {
  return values.length > 0 && values.every((v) => v === values[0]) ? values[0] : null;
}

export function MultiSkirtingRow({ rooms, disabled, open, onToggle }: Props) {
  const { t } = useTranslation();
  const words = useSkirtingWords();
  const chosen = rooms.map(chosenSkirting);
  const onState = common(chosen.map((s) => (!s ? 'unset' : s.on ? 'on' : 'off')));
  const height = common(chosen.map((s) => (s?.on ? s.heightMM : null)));
  const kind = common(chosen.map((s) => (s?.on ? s.kind : null)));

  const set = (patch: Partial<RoomSkirting>) =>
    transaction(t('skirtingDetails.row', 'Golvlist'), () => {
      const fresh = useFloorMapStore.getState().shapes;
      for (const room of rooms) {
        const now = fresh.find((s) => s.id === room.id) ?? room;
        const own = chosenSkirting(now);
        writeSkirting(now, { ...DEFAULT_SKIRTING, ...own, on: own?.on ?? true, ...patch });
      }
    });

  const value =
    onState === 'on' && height !== null && kind !== null
      ? words({ ...DEFAULT_SKIRTING, heightMM: height, kind })
      : onState === 'off'
        ? t('skirtingDetails.none', 'ingen')
        : onState === 'unset'
          ? t('skirtingDetails.notChosen', 'inte vald')
          : t('multiDetails.mixed', 'blandat');

  return (
    <Row id="multi-skirting" label={t('skirtingDetails.row', 'Golvlist')} value={value} unset={onState !== 'on'} open={open} onToggle={onToggle}>
      <Choice
        label={t('skirtingDetails.onLabelMany', 'Golvlist i rummen')}
        options={[
          { value: 'on', label: t('skirtingDetails.on', 'Ja, runt rummet') },
          { value: 'off', label: t('skirtingDetails.off', 'Ingen golvlist') },
        ]}
        value={onState === 'on' || onState === 'off' ? onState : null}
        onPick={(v) => set({ on: v === 'on' })}
        disabled={disabled}
        testPrefix="multi-skirting"
      />
      {onState === 'on' && (
        <>
          <Choice
            label={t('skirtingDetails.height', 'Höjd')}
            options={SKIRTING_HEIGHTS_MM.map((h) => ({ value: String(h), label: String(h) }))}
            value={height !== null ? String(height) : null}
            onPick={(h) => set({ heightMM: Number(h) })}
            disabled={disabled}
            testPrefix="multi-skirting-height"
          />
          <Choice
            label={t('skirtingDetails.kindLabel', 'Sort')}
            options={SKIRTING_KINDS.map((k) => ({ value: k.value, label: t(k.labelKey, k.fallback) }))}
            value={kind}
            onPick={(k) => set({ kind: k })}
            disabled={disabled}
            testPrefix="multi-skirting-kind"
          />
        </>
      )}
    </Row>
  );
}
