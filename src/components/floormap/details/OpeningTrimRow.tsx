/**
 * "Karm och foder" in Öppningsdetaljer (domen 8 dec § 3): the foder round the opening on the wall's face, in the same
 * order and with the same pickers as the room's golvlist. Both sides alike is the standard; "Andra sidan" sets the
 * other side apart (no foder, another width or sort). An inner window has neither foder nor a visible karm by default.
 * A change asks about the other doors (or windows) in one step.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { hasSill } from '../editor/geometry/openingGeometry';
import { isInnerWindow } from '../editor/geometry/openingName';
import { roomsBesideWall } from '../editor/geometry/wallSides';
import { TRIM_KINDS, TRIM_WIDTHS_MM, trimOf, trimSides, type OpeningTrim, type TrimKind } from '../editor/geometry/openingTrim';
import { trimOffer, writeTrim } from '../utils/trimOffer';
import type { SiblingOffer } from '../utils/siblings';
import { wallPaintChip } from '../utils/roomFinish';
import { paintLabel, type PaintSpec } from '@/lib/paintColour';
import { Choice, Row } from './panelParts';
import { PaintPicker } from './PaintPicker';
import { SiblingOfferBar } from './SiblingOfferBar';

const metres = (mm: number) => `${(mm / 1000).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`;

interface Props {
  opening: FloorMapShape;
  shapes: FloorMapShape[];
  disabled: boolean;
  open: boolean;
  onToggle: (id: string) => void;
}

export function OpeningTrimRow({ opening, shapes, disabled, open, onToggle }: Props) {
  const { t } = useTranslation();
  const [offer, setOffer] = useState<SiblingOffer | null>(null);
  const { trim } = trimOf(opening, shapes);
  const inner = isInnerWindow(opening, shapes);
  const kindWord = (k: TrimKind) => {
    const kind = TRIM_KINDS.find((x) => x.value === k);
    return kind ? t(kind.labelKey, kind.fallback) : k;
  };
  const words = (x: OpeningTrim) => (x.widthMM > 0 ? `${x.widthMM} mm ${kindWord(x.kind)}` : t('trim.none', 'Inget foder'));
  const colourName = () => {
    const chip = wallPaintChip(trim.color ?? null);
    return paintLabel(trim.paint) ?? (chip ? t(chip.labelKey, chip.fallback).toLowerCase() : t('skirtingDetails.whiteShort', 'vit'));
  };

  const set = (patch: Partial<OpeningTrim>) => {
    const next: OpeningTrim = { ...trim, ...patch };
    writeTrim(opening, next);
    setOffer(trimOffer(opening, useFloorMapStore.getState().shapes, next, words, t));
  };

  const wall = shapes.find((s) => s.id === opening.parentWallId);
  const rooms = wall ? roomsBesideWall(wall, shapes, wall.planId ?? null) : { front: null, back: null };
  const twoSides = !hasSill(opening.openingKind ?? 'door') || (!!rooms.front && !!rooms.back);
  const here = rooms.front?.name?.trim();
  const there = rooms.back?.name?.trim();
  const otherValue: 'same' | 'none' | number = !trim.back ? 'same' : trim.back.widthMM <= 0 ? 'none' : trim.back.widthMM;
  const buyMM = trimSides(opening, shapes).reduce((n, s) => n + s.lengthMM, 0);

  const value =
    trim.widthMM > 0
      ? `${t('trim.foder', 'Foder')} ${trim.widthMM} mm ${kindWord(trim.kind)} · ${colourName()}`
      : inner
        ? t('trim.innerNone', 'Utan karm, glaset sitter i väggen')
        : t('trim.none', 'Inget foder');

  return (
    <Row
      id="opening-trim"
      label={t('trim.row', 'Karm och foder')}
      value={value}
      unset={trim.widthMM <= 0}
      open={open}
      onToggle={onToggle}
      hint={t('trim.what', 'Karmen är ramen i väggens hål och finns på varje dörr. Fodret är listen runt öppningen på väggens yta.')}
    >
      <Choice
        label={t('trim.width', 'Foder, mm')}
        options={[{ value: '0', label: t('trim.noneShort', 'Inget') }, ...TRIM_WIDTHS_MM.map((w) => ({ value: String(w), label: String(w) }))]}
        value={String(trim.widthMM)}
        onPick={(v) => set({ widthMM: Number(v) })}
        disabled={disabled}
        testPrefix="trim-width"
      />
      {offer && <SiblingOfferBar key={offer.questionKey + offer.targets.length} offer={offer} onDone={() => setOffer(null)} />}
      {trim.widthMM > 0 && (
        <>
          <Choice
            label={t('trim.kindLabel', 'Sort')}
            options={TRIM_KINDS.map((k) => ({ value: k.value, label: t(k.labelKey, k.fallback) }))}
            value={trim.kind}
            onPick={(kind) => set({ kind })}
            disabled={disabled}
            testPrefix="trim-kind"
          />
          <div className="mt-3">
            <p className="mb-1.5 text-[11px] text-gray-500">
              {t('skirtingDetails.colour', 'Kulör')} · <span className="text-gray-700">{colourName()}</span>
            </p>
            <PaintPicker
              hex={trim.color ?? null}
              spec={trim.paint ?? null}
              onHex={(hex) => set({ color: hex })}
              onSpec={(spec: PaintSpec | null) => set({ paint: spec })}
              onPaint={(hex, spec) => set({ color: hex, paint: spec })}
              disabled={disabled}
              testPrefix="trim-paint"
            />
          </div>
          {twoSides && (
            <Choice
              label={there ? t('trim.otherSideTo', 'Andra sidan, mot {{room}}', { room: there }) : t('trim.otherSide', 'Andra sidan')}
              options={[
                { value: 'same', label: here ? t('trim.sameAsHere', 'Samma som här') : t('trim.same', 'Samma') },
                { value: 'none', label: t('trim.none', 'Inget foder') },
                ...TRIM_WIDTHS_MM.map((w) => ({ value: String(w), label: String(w) })),
              ]}
              value={String(otherValue)}
              hint={t('trim.otherSideHint', 'Standard är samma foder på båda sidor. Välj något annat bara om den sidan skiljer sig.')}
              onPick={(v) =>
                set({ back: v === 'same' ? null : { widthMM: v === 'none' ? 0 : Number(v), kind: trim.back?.kind ?? trim.kind } })
              }
              disabled={disabled}
              testPrefix="trim-other"
            />
          )}
          <dl className="mt-3 text-[12px]" data-testid="trim-length">
            <div className="flex justify-between gap-3">
              <dt className="text-gray-700">{t('trim.buy', 'Att köpa')}</dt>
              <dd className="tabular-nums text-gray-900">{metres(buyMM)}</dd>
            </div>
          </dl>
        </>
      )}
    </Row>
  );
}
