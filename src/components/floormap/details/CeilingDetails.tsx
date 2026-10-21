/**
 * Taket in the room panel (BACKLOG surfaces-and-objects-in-all-three-views):
 * the ceiling's colour and finish, and its height as the walls give it. The
 * same rows open from a click on the ceiling in 3D (walking round) and on the
 * ceiling edge in the wall view.
 *
 * Stored on the room shape (`metadata.ceiling`, one undo step) and, for a
 * room linked to a rooms row, mirrored into ceiling_spec.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { saveRoomFinishToDb, wallPaintChip } from '../utils/roomFinish';
import { CEILING_FINISHES, ceilingOf, type RoomCeiling } from '../editor/geometry/roomSurfaces';
import { ceilingSpecFields } from '../editor/sync/roomSurfaceMirror';
import { roomDrawnMetrics } from '../editor/sync/roomDrawnMetrics';
import { getAdminDefaults } from '../canvas/constants';
import { paintLabel, type PaintSpec } from '@/lib/paintColour';
import { Choice, Row, RowGroup } from './panelParts';
import { PaintPicker } from './PaintPicker';

export function CeilingDetails({
  room,
  shapes,
  disabled,
  openId,
  onToggle,
}: {
  room: FloorMapShape;
  shapes: FloorMapShape[];
  disabled: boolean;
  openId: string | null;
  onToggle: (id: string) => void;
}) {
  const { t } = useTranslation();
  const ceiling = ceilingOf(room);
  const heightMm = useMemo(() => roomDrawnMetrics(room, shapes, getAdminDefaults().wallHeightMM).ceilingHeightMm, [room, shapes]);

  const set = (patch: Partial<RoomCeiling>) => {
    const next: RoomCeiling = { ...ceiling, ...patch };
    execute('shape.update', { id: room.id, updates: { metadata: { ...room.metadata, ceiling: next } } });
    if (!room.roomId) return;
    void saveRoomFinishToDb(room.roomId, { ceiling: ceilingSpecFields(next) }).then((ok) => {
      if (!ok) toast.error(t('floormap.finish.roomSaveError', 'Ytan sparades på ritningen men inte i rummets detaljer'));
    });
  };
  const setPaint = (hex: string | null, paint: PaintSpec | null) => set({ color: hex, paint });

  const chip = wallPaintChip(ceiling.color ?? null);
  const paintValue =
    paintLabel(ceiling.paint) ?? (chip ? t(chip.labelKey, chip.fallback) : ceiling.color ?? t('ceilingDetails.white', 'inte vald (ritas vit)'));
  const finish = CEILING_FINISHES.find((f) => f.value === ceiling.finish);

  return (
    <RowGroup title={t('ceilingDetails.group', 'Taket')} testId="ceiling-details">
      <Row
        id="ceiling-paint"
        label={t('ceilingDetails.paint', 'Takfärg')}
        value={paintValue}
        unset={!ceiling.color && !ceiling.paint}
        swatch={ceiling.color ?? null}
        open={openId === 'ceiling-paint'}
        onToggle={onToggle}
      >
        <PaintPicker
          hex={ceiling.color}
          spec={ceiling.paint}
          onHex={(hex) => setPaint(hex, ceiling.paint ?? null)}
          onSpec={(spec) => setPaint(ceiling.color ?? null, spec)}
          onPaint={setPaint}
          disabled={disabled}
          testPrefix="ceiling-paint"
          expanded
        />
        <p className="mt-2 text-[11px] text-gray-500">{t('ceilingDetails.paintHint', 'Syns i 3D när du går runt i rummet, och i väggvyn.')}</p>
      </Row>
      <Row
        id="ceiling-finish"
        label={t('ceilingDetails.finishRow', 'Ytskikt')}
        value={finish ? t(finish.labelKey, finish.fallback) : t('floorDetails.notChosen', 'inte vald')}
        unset={!finish}
        open={openId === 'ceiling-finish'}
        onToggle={onToggle}
      >
        <Choice
          label={t('ceilingDetails.finishLabel', 'Vad är taket gjort av?')}
          options={CEILING_FINISHES.map((f) => ({ value: f.value, label: t(f.labelKey, f.fallback) }))}
          value={ceiling.finish ?? null}
          onPick={(v) => set({ finish: v })}
          disabled={disabled}
          testPrefix="ceiling-finish"
        />
      </Row>
      <Row
        info
        id="ceiling-height"
        label={t('ceilingDetails.height', 'Takhöjd')}
        value={heightMm ? `${heightMm.toLocaleString('sv-SE')} mm` : t('ceilingDetails.noWalls', 'inga väggar')}
        unset={!heightMm}
        open={openId === 'ceiling-height'}
        onToggle={onToggle}
      >
        <p className="text-[11px] text-gray-500">
          {t('ceilingDetails.heightHint', 'Läses från väggarna runt rummet. Ändra den på väggen: dubbelklicka en vägg och ändra höjden.')}
        </p>
      </Row>
    </RowGroup>
  );
}
