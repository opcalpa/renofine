/**
 * Taket in the room panel (BACKLOG surfaces-and-objects-in-all-three-views):
 * the ceiling's colour and finish, and its height as the walls give it. Typing a height here
 * sets it on every wall around the room that reaches the ceiling, as one undo step. The
 * same rows open from a click on the ceiling in 3D (walking round) and on the
 * ceiling edge in the wall view.
 *
 * Stored on the room shape (`metadata.ceiling`, one undo step) and, for a
 * room linked to a rooms row, mirrored into ceiling_spec.
 */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { saveRoomFinishToDb, wallPaintChip } from '../utils/roomFinish';
import { CEILING_FINISHES, CEILING_LINES_MM, ceilingLineMM, ceilingOf, type RoomCeiling } from '../editor/geometry/roomSurfaces';
import { ceilingLineOffer, writeCeilingLine } from '../utils/ceilingLineOffer';
import type { SiblingOffer } from '../utils/siblings';
import { useFloorMapStore } from '../store';
import { SiblingOfferBar } from './SiblingOfferBar';
import { ceilingSpecFields } from '../editor/sync/roomSurfaceMirror';
import { roomDrawnMetrics, wallsAroundRoom } from '../editor/sync/roomDrawnMetrics';
import { wallKindOf } from '../utils/wallKind';
import { getAdminDefaults } from '../canvas/constants';
import { paintLabel, type PaintSpec } from '@/lib/paintColour';
import { Choice, Row, RowGroup } from './panelParts';
import { PaintPicker } from './PaintPicker';
import { MmField } from './ObjectDetailsPanel';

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
  // The walls that reach the ceiling: a railing, a room boundary or a half wall kept lower stay as they are.
  const ceilingWalls = useMemo(() => {
    if (!heightMm) return [];
    const fallback = getAdminDefaults().wallHeightMM;
    return wallsAroundRoom(room, shapes).filter((w) => {
      const kind = wallKindOf(w);
      return (kind === 'wall' || kind === 'glass') && (w.heightMM ?? fallback) >= heightMm;
    });
  }, [room, shapes, heightMm]);
  const setHeight = (mm: number) => {
    if (!ceilingWalls.length || mm === heightMm) return;
    execute('wall.setHeight', { ids: ceilingWalls.map((w) => w.id), heightMM: mm });
  };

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
  const line = ceilingLineMM(room);
  const lineWords = (mm: number) => (mm > 0 ? t('ceilingLine.value', '{{mm}} mm', { mm }) : t('ceilingLine.no', 'Nej'));
  const [lineOffer, setLineOffer] = useState<SiblingOffer | null>(null);

  return (
    <RowGroup
      title={t('ceilingDetails.group', 'Taket')}
      testId="ceiling-details"
      fold={{
        key: 'ceiling',
        swatch: ceiling.color ?? null,
        // The closed Taket: its colour and its height ("Vit · h 2 400").
        summary: [
          paintLabel(ceiling.paint) ?? (chip ? t(chip.labelKey, chip.fallback) : t('ceilingDetails.notChosenShort', 'ingen färg vald')),
          heightMm ? `h ${heightMm.toLocaleString('sv-SE')}` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        reveal: !!openId?.startsWith('ceiling-'),
      }}
    >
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
        id="ceiling-line"
        label={t('ceilingLine.row', 'Takfärgen ned på väggen')}
        value={lineWords(line)}
        unset={line <= 0}
        open={openId === 'ceiling-line'}
        onToggle={onToggle}
      >
        <Choice
          label={t('ceilingLine.label', 'Hur långt ned, mm')}
          options={[{ value: '0', label: t('ceilingLine.no', 'Nej') }, ...CEILING_LINES_MM.map((mm) => ({ value: String(mm), label: String(mm) }))]}
          value={String(line)}
          hint={t('ceilingLine.hint', 'Målaren drar takfärgen en bit ned på väggen, så skarven blir en rak linje. Ändrar inte hur mycket färg som går åt.')}
          onPick={(v) => {
            const mm = Number(v);
            writeCeilingLine(room, mm);
            setLineOffer(ceilingLineOffer(room, useFloorMapStore.getState().shapes, mm, lineWords, t));
          }}
          disabled={disabled}
          testPrefix="ceiling-line"
        />
        {lineOffer && <SiblingOfferBar key={lineOffer.targets.length} offer={lineOffer} onDone={() => setLineOffer(null)} />}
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
        id="ceiling-height"
        label={t('ceilingDetails.height', 'Takhöjd')}
        value={heightMm ? `${heightMm.toLocaleString('sv-SE')} mm` : t('ceilingDetails.noWalls', 'inga väggar')}
        unset={!heightMm}
        open={openId === 'ceiling-height'}
        onToggle={onToggle}
      >
        {heightMm ? (
          <>
            <MmField
              label={t('ceilingDetails.height', 'Takhöjd')}
              value={heightMm}
              min={1000}
              disabled={disabled}
              testId="ceiling-height-input"
              onCommit={setHeight}
            />
            <p className="mt-2 text-[11px] text-gray-500">
              {t('ceilingDetails.heightSets', 'Ändrar höjden på rummets {{count}} väggar. Halvväggar och räcken står kvar.', { count: ceilingWalls.length })}
            </p>
          </>
        ) : (
          <p className="text-[11px] text-gray-500">{t('ceilingDetails.heightNoWalls', 'Rita väggar runt rummet, så får det en takhöjd.')}</p>
        )}
      </Row>
    </RowGroup>
  );
}
