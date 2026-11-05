/**
 * Golvsockel in Golvdetaljer (BACKLOG skirting-as-room-surface): one row for
 * the room's skirting board. Switched on it runs round the whole room except
 * at doors, units on the floor (they have their own plinth) and the wall
 * faces set to "no skirting here" in Väggdetaljer. Height, kind, colour and a
 * product link; the length is the takeoff's, so the row and Mängder agree.
 *
 * Stored on the room shape (`metadata.skirting`, one undo step) and, for a
 * room linked to a rooms row, mirrored into floor_spec.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { roomTakeoff } from '../editor/takeoff/roomTakeoff';
import { getAdminDefaults } from '../canvas/constants';
import { saveRoomFinishToDb, wallPaintChip } from '../utils/roomFinish';
import {
  DEFAULT_SKIRTING,
  SKIRTING_HEIGHTS_MM,
  SKIRTING_KINDS,
  skirtingColor,
  type RoomSkirting,
} from '../editor/geometry/roomSurfaces';
import { skirtingSpecFields } from '../editor/sync/roomSurfaceMirror';
import { paintLabel, type PaintSpec } from '@/lib/paintColour';
import { Choice, Row, TextField, usePanelReadOnly } from './panelParts';
import { PaintPicker } from './PaintPicker';
import { MmField } from './ObjectDetailsPanel';

const metres = (mm: number) => `${(mm / 1000).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`;

/** "70 mm slät" — the words the takeoff, the row and the worker read. */
export function useSkirtingWords() {
  const { t } = useTranslation();
  return (s: RoomSkirting) => {
    const kind = SKIRTING_KINDS.find((k) => k.value === s.kind);
    return `${s.heightMM.toLocaleString('sv-SE')} mm ${kind ? t(kind.labelKey, kind.fallback) : ''}`.trim();
  };
}

export function SkirtingRow({
  room,
  shapes,
  disabled,
  open,
  onToggle,
}: {
  room: FloorMapShape;
  shapes: FloorMapShape[];
  disabled: boolean;
  open: boolean;
  onToggle: (id: string) => void;
}) {
  const { t } = useTranslation();
  const readOnly = usePanelReadOnly();
  const words = useSkirtingWords();
  const stored = room.metadata?.skirting as RoomSkirting | undefined;
  const skirting: RoomSkirting = { ...DEFAULT_SKIRTING, ...stored, on: !!stored?.on };
  const takeoff = useMemo(() => roomTakeoff(room, shapes, getAdminDefaults().wallHeightMM), [room, shapes]);

  const set = (patch: Partial<RoomSkirting>) => {
    const next: RoomSkirting = { ...skirting, ...patch };
    execute('shape.update', { id: room.id, updates: { metadata: { ...room.metadata, skirting: next } } });
    if (!room.roomId) return;
    void saveRoomFinishToDb(room.roomId, { floor: skirtingSpecFields(next) }).then((ok) => {
      if (!ok) toast.error(t('floormap.finish.roomSaveError', 'Ytan sparades på ritningen men inte i rummets detaljer'));
    });
  };
  const setPaint = (hex: string | null, paint: PaintSpec | null) => set({ color: hex, paint });

  const colourName = () => {
    const chip = wallPaintChip(skirting.color ?? null);
    return paintLabel(skirting.paint) ?? (chip ? t(chip.labelKey, chip.fallback).toLowerCase() : skirting.color ?? t('skirtingDetails.white', 'vit (förval)'));
  };
  const value = skirting.on
    ? `${words(skirting)} · ${metres(takeoff.skirtingMm)}`
    : stored
      ? t('skirtingDetails.none', 'ingen')
      : t('skirtingDetails.notChosen', 'inte vald');
  const off = disabled || readOnly;

  return (
    <Row
      id="room-skirting"
      label={t('skirtingDetails.row', 'Golvlist')}
      value={value}
      unset={!skirting.on}
      swatch={skirting.on ? skirtingColor(skirting) : null}
      open={open}
      onToggle={onToggle}
      hint={
        <>
          <span className="block" data-testid="skirting-what">
            {t('skirtingDetails.what', 'Golvlisten ritas runt hela rummet utom vid dörrar, framför skåp med egen sockel och där du valt bort den.')}
          </span>
          <span className="mt-1.5 block">
            {t('skirtingDetails.exceptHint', 'Ingen golvlist på en vägg (bakom skåp, vid en skjutdörr)? Dubbelklicka väggen på planen (eller Ange ytskikt för väggen i väggvyn) och välj "Ingen golvlist här".')}
          </span>
        </>
      }
    >
      <Choice
        label={t('skirtingDetails.onLabel', 'Golvlist i rummet')}
        options={[
          { value: 'on', label: t('skirtingDetails.on', 'Ja, runt rummet') },
          { value: 'off', label: t('skirtingDetails.off', 'Ingen golvlist') },
        ]}
        value={skirting.on ? 'on' : stored ? 'off' : null}
        onPick={(v) => set({ on: v === 'on' })}
        disabled={disabled}
        testPrefix="skirting"
      />
      {skirting.on && (
        <>
          <div className="mt-3">
            <p className="mb-1.5 text-[11px] text-gray-500">{t('skirtingDetails.height', 'Höjd')}</p>
            <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={t('skirtingDetails.height', 'Höjd')}>
              {SKIRTING_HEIGHTS_MM.map((h) => (
                <button
                  key={h}
                  type="button"
                  role="radio"
                  aria-checked={skirting.heightMM === h}
                  disabled={off}
                  onClick={() => skirting.heightMM !== h && set({ heightMM: h })}
                  data-testid={`skirting-height-${h}`}
                  className={
                    skirting.heightMM === h
                      ? 'h-7 rounded-full border border-primary bg-primary px-2.5 text-xs text-primary-foreground'
                      : 'h-7 rounded-full border border-gray-200 px-2.5 text-xs text-gray-700 hover:border-gray-400 hover:bg-gray-50'
                  }
                >
                  {h}
                </button>
              ))}
              <div className="w-20">
                <MmField
                  label=""
                  value={skirting.heightMM}
                  min={20}
                  disabled={off}
                  testId="skirting-height"
                  onCommit={(mm) => set({ heightMM: Math.min(400, mm) })}
                />
              </div>
            </div>
          </div>
          <Choice
            label={t('skirtingDetails.kindLabel', 'Sort')}
            options={SKIRTING_KINDS.map((k) => ({ value: k.value, label: t(k.labelKey, k.fallback) }))}
            value={skirting.kind}
            onPick={(kind) => set({ kind })}
            disabled={disabled}
            testPrefix="skirting-kind"
          />
          <div className="mt-3">
            <p className="mb-1.5 text-[11px] text-gray-500">
              {t('skirtingDetails.colour', 'Kulör')} · <span className="text-gray-700">{colourName()}</span>
            </p>
            <PaintPicker
              hex={skirting.color}
              spec={skirting.paint}
              onHex={(hex) => setPaint(hex, skirting.paint ?? null)}
              onSpec={(spec) => setPaint(skirting.color ?? null, spec)}
              onPaint={setPaint}
              disabled={disabled}
              testPrefix="skirting-paint"
            />
          </div>
          <div className="mt-3 flex items-end gap-1.5">
            <div className="min-w-0 flex-1">
              <TextField
                label={t('skirtingDetails.link', 'Länk till sockeln (butik, produkt)')}
                value={skirting.link ?? ''}
                placeholder="https://…"
                disabled={disabled}
                onCommit={(v) => set({ link: v || null })}
              />
            </div>
            {skirting.link && (
              <a
                href={/^https?:\/\//.test(skirting.link) ? skirting.link : `https://${skirting.link}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t('paint.openUrl', 'Öppna länken')}
                data-testid="skirting-open-link"
                className="mb-px flex h-9 w-9 shrink-0 items-center justify-center rounded-md border text-gray-600 hover:bg-gray-50"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </div>
          <dl className="mt-3 space-y-0.5 text-[12px]" data-testid="skirting-length">
            <div className="flex justify-between gap-3">
              <dt className="text-gray-700">{t('skirtingDetails.length', 'Att köpa')}</dt>
              <dd className="tabular-nums text-gray-900">{metres(takeoff.skirtingMm)}</dd>
            </div>
            {takeoff.skirtingBehindObjectsMm > 0 && (
              <div className="flex justify-between gap-3 pl-3 text-gray-500">
                <dt>{t('skirtingDetails.behind', 'avdraget: framför skåp med egen sockel')}</dt>
                <dd className="tabular-nums">{metres(takeoff.skirtingBehindObjectsMm)}</dd>
              </div>
            )}
            {takeoff.skirtingExceptMm > 0 && (
              <div className="flex justify-between gap-3 pl-3 text-gray-500">
                <dt>{t('skirtingDetails.except', 'avdraget: där du valt bort den')}</dt>
                <dd className="tabular-nums">{metres(takeoff.skirtingExceptMm)}</dd>
              </div>
            )}
          </dl>
        </>
      )}
    </Row>
  );
}
