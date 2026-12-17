/**
 * The floor facts a room and a floor zone share — material and laying, what
 * happens to the floor, underfloor heating — as the rows of Golvdetaljer.
 * The caller decides where a change goes (the room shape + floor_spec, or one
 * zone on the room).
 */

import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';
import type { FloorState } from '../types';
import { FLOOR_FINISH_CHOICES, floorFinishUpdates } from '../utils/roomFinish';
import { FLOOR_STATES, HEATING_STROKE } from '../utils/floorLegend';
import type { FloorPatternId } from '../canvas/utils/surfacePatterns';
import {
  STAVE_FORMATS,
  TILE_FORMATS,
  floorPatternFor,
  floorPieces,
  floorSwatchUrl,
  type FloorLayout,
} from '../canvas/utils/floorPattern';
import { paintLabel, type PaintSpec as PaintSpec } from '@/lib/paintColour';
import { Row } from './panelParts';
import { PaintPicker } from './PaintPicker';

/** How a wooden floor is laid; stored as the floor_spec specification. */
export const LAYINGS: { pattern: FloorPatternId; spec: string; labelKey: string; fallback: string }[] = [
  { pattern: 'plank', spec: 'rak stav', labelKey: 'floorDetails.laying.plank', fallback: 'Rak stav' },
  { pattern: 'herringbone', spec: 'fiskben', labelKey: 'floorDetails.laying.herringbone', fallback: 'Fiskben' },
];
const WOOD = new Set(['parkett', 'laminat']);

export const Swatch = ({
  tint,
  pattern,
  material,
  fill,
  layout,
}: {
  tint: string | null;
  pattern: FloorPatternId | null;
  material?: string | null;
  fill?: string;
  layout?: FloorLayout | null;
}) => {
  const piece = fill ? null : layout ? floorPieces(pattern, material, layout) : floorPatternFor(pattern, material);
  const url = piece ? floorSwatchUrl(piece, tint) : null;
  return (
    <span
      className="inline-block h-5 w-5 shrink-0 rounded-[3px] border border-black/15"
      style={{ backgroundColor: fill ?? tint ?? '#f3f4f6', backgroundImage: url ? `url("${url}")` : undefined, backgroundSize: 'cover' }}
    />
  );
};

/** The same swatch as a CSS background, for a panel row's box. */
export function swatchBackground(
  tint: string | null,
  pattern: FloorPatternId | null,
  material?: string | null,
  layout?: FloorLayout | null,
  fill?: string
): string {
  const piece = fill ? null : layout ? floorPieces(pattern, material, layout) : floorPatternFor(pattern, material);
  const url = piece ? floorSwatchUrl(piece, tint) : null;
  return `${url ? `url("${url}") center / cover, ` : ''}${fill ?? tint ?? '#f3f4f6'}`;
}

export interface FloorSpecValue {
  material: string | null;
  tint: string | null;
  pattern: string | null;
  state: FloorState | null;
  heating: boolean;
  layout: FloorLayout | null;
  paint: PaintSpec | null;
}

interface FloorSpecSectionsProps {
  value: FloorSpecValue;
  disabled: boolean;
  onMaterial: (material: string | null) => void;
  onLaying: (laying: (typeof LAYINGS)[number]) => void;
  onState: (state: FloorState | null) => void;
  onHeating: (on: boolean) => void;
  /** Merge into the floor's layout (laying, format, direction, frieze). */
  onLayout: (patch: FloorLayout) => void;
  /** The floor's colour: hex for the drawing, code and make for the purchase. null hex = the material's tone. */
  onPaint: (hex: string | null, spec: PaintSpec | null) => void;
  heatingLabel: string;
  /** The panel's one open row. */
  openId: string | null;
  onToggle: (id: string) => void;
}

const chip = (active: boolean) =>
  cn(
    'h-7 rounded-full border px-2.5 text-xs tabular-nums transition-colors disabled:opacity-60',
    active ? 'border-primary bg-primary text-primary-foreground' : 'border-gray-200 text-gray-700 hover:border-gray-400 hover:bg-gray-50'
  );

const ChipRow = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="mt-3">
    <p className="mb-1.5 text-[11px] text-gray-500">{label}</p>
    <div className="flex flex-wrap gap-1.5">{children}</div>
  </div>
);

/** 70 × 490 mm reads as "7 × 49" (cm), the way formats are sold. */
const cm = (mm: number) => (mm / 10).toLocaleString('sv-SE', { maximumFractionDigits: 1 });

/** Laying, format, direction and frieze for a floor laid in pieces. */
function LayoutControls({ value, disabled, onLayout }: { value: FloorSpecValue; disabled: boolean; onLayout: (patch: FloorLayout) => void }) {
  const { t } = useTranslation();
  const piece = floorPieces(value.pattern, value.material, value.layout);
  if (!piece || piece.laying === 'dots') return null;
  const formats = piece.wood ? STAVE_FORMATS : TILE_FORMATS;
  const tileLaying = value.layout?.laying ?? (piece.laying === 'staggered' ? 'staggered' : 'grid');
  const turn = value.layout?.turn ?? 0;
  const border = !!piece.border;
  return (
    <>
      {!piece.wood && (
        <ChipRow label={t('floorDetails.laying.title', 'Läggning')}>
          {(['grid', 'staggered', 'diagonal'] as const).map((l) => (
            <button key={l} type="button" disabled={disabled} aria-pressed={tileLaying === l} data-testid={`room-floor-tile-laying-${l}`} onClick={() => onLayout({ laying: l })} className={chip(tileLaying === l)}>
              {t(`floorDetails.laying.${l}`, l)}
            </button>
          ))}
        </ChipRow>
      )}
      <ChipRow label={t('floorDetails.format', 'Format (cm)')}>
        {formats.map(([w, l]) => {
          const active = piece.w === w && piece.l === l;
          return (
            <button key={`${w}x${l}`} type="button" disabled={disabled} aria-pressed={active} data-testid={`room-floor-format-${w}x${l}`} onClick={() => onLayout({ w, l })} className={chip(active)}>
              {cm(w)} × {cm(l)}
            </button>
          );
        })}
      </ChipRow>
      <ChipRow label={t('floorDetails.direction', 'Riktning')}>
        {([0, 90] as const).map((d) => (
          <button key={d} type="button" disabled={disabled} aria-pressed={turn === d} data-testid={`room-floor-turn-${d}`} onClick={() => onLayout({ turn: d })} className={chip(turn === d)}>
            {d === 0 ? t('floorDetails.alongWall', 'Längs längsta väggen') : t('floorDetails.acrossWall', 'Tvärs')}
          </button>
        ))}
      </ChipRow>
      {piece.wood && (
        <label className="mt-3 flex items-center justify-between gap-3 text-sm text-gray-800">
          <span>
            {t('floorDetails.border', 'Fris längs väggarna')}
            {border && <span className="ml-1.5 text-[11px] text-gray-500">{piece.border} mm</span>}
          </span>
          <Switch checked={border} disabled={disabled} onCheckedChange={(on) => onLayout({ border: on })} data-testid="room-floor-border" />
        </label>
      )}
    </>
  );
}

type T = ReturnType<typeof useTranslation>['t'];

/** What the rows say about a floor, worked out once: the rows and the closed Golvet read the same words. */
function floorFacts(value: FloorSpecValue, t: T) {
  const choice = FLOOR_FINISH_CHOICES.find((c) => c.value === value.material);
  const pattern = (value.pattern as FloorPatternId) ?? null;
  const floorBox = value.material ? swatchBackground(value.tint, pattern, value.material, value.layout) : null;
  const piece = value.material ? floorPieces(value.pattern, value.material, value.layout) : null;
  const laidInPieces = !!piece && piece.laying !== 'dots';
  const layingName = (() => {
    if (!piece) return null;
    if (piece.wood) {
      const l = LAYINGS.find((x) => x.pattern === value.pattern);
      return l ? t(l.labelKey, l.fallback) : null;
    }
    const tl = value.layout?.laying ?? (piece.laying === 'staggered' ? 'staggered' : 'grid');
    return t(`floorDetails.laying.${tl}`, tl);
  })();
  const layingValue = piece
    ? [
        layingName,
        `${cm(piece.w)} × ${cm(piece.l)}`,
        (value.layout?.turn ?? 0) === 90 ? t('floorDetails.acrossWall', 'Tvärs').toLowerCase() : t('floorDetails.alongWall', 'Längs längsta väggen').toLowerCase(),
        piece.wood && piece.border ? t('floorDetails.withBorder', 'fris') : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  const stateOption = FLOOR_STATES.find((s) => s.value === value.state);
  return { choice, pattern, floorBox, piece, laidInPieces, layingName, layingValue, stateOption };
}

/** The closed Golvet in a few words: the floor, how it is laid, what is done to it ("Ek · Rak stav · Nytt golv"). */
export function floorSummary(value: FloorSpecValue, t: T): { swatch: string | null; text: string } {
  const { choice, floorBox, layingName, stateOption } = floorFacts(value, t);
  if (!choice || !value.material) return { swatch: null, text: t('floorDetails.notChosen', 'inte valt') };
  const text = [t(choice.labelKey, choice.fallback), layingName, stateOption ? t(stateOption.labelKey, stateOption.fallback) : null].filter(Boolean).join(' · ');
  return { swatch: floorBox, text };
}

export function FloorSpecSections({ value, disabled, onMaterial, onLaying, onState, onHeating, onLayout, onPaint, heatingLabel, openId, onToggle }: FloorSpecSectionsProps) {
  const { t } = useTranslation();
  const { choice, pattern, floorBox, piece, laidInPieces, layingValue, stateOption } = floorFacts(value, t);
  const row = (id: string) => ({ id: `floor-${id}`, open: openId === `floor-${id}`, onToggle });
  return (
    <>
      <Row
        {...row('material')}
        label={t('floorDetails.material', 'Golv')}
        value={choice && value.material ? t(choice.labelKey, choice.fallback) : t('floorDetails.notChosen', 'inte valt')}
        unset={!value.material}
        swatch={floorBox}
      >
        <div className="grid grid-cols-2 gap-1.5">
          {FLOOR_FINISH_CHOICES.map((c) => {
            const look = floorFinishUpdates(c.value);
            const active = value.material === c.value;
            return (
              <button
                key={c.value ?? 'none'}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                data-testid={`room-floor-material-${c.value ?? 'none'}`}
                onClick={() => c.value !== value.material && onMaterial(c.value)}
                className={cn(
                  'flex h-9 min-w-0 items-center gap-2 rounded-md border px-2 text-left text-sm text-gray-800 hover:bg-gray-50 disabled:opacity-60',
                  active && 'border-primary bg-primary/5 ring-1 ring-primary'
                )}
              >
                <Swatch tint={look.surfaceTint ?? null} pattern={(look.surfacePattern as FloorPatternId) ?? null} material={c.value} />
                <span className="truncate">{t(c.labelKey, c.fallback)}</span>
              </button>
            );
          })}
        </div>
      </Row>

      {laidInPieces && (
        <Row {...row('laying')} label={t('floorDetails.laying.title', 'Läggning')} value={layingValue} swatch={floorBox}>
          {value.material && WOOD.has(value.material) && (
            <div className="flex gap-1.5">
              {LAYINGS.map((l) => {
                const active = value.pattern === l.pattern;
                return (
                  <button
                    key={l.pattern}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    data-testid={`room-floor-laying-${l.pattern}`}
                    onClick={() => !active && onLaying(l)}
                    className={cn(
                      'flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border text-sm text-gray-800 hover:bg-gray-50',
                      active && 'border-primary bg-primary/5 ring-1 ring-primary'
                    )}
                  >
                    <Swatch tint={value.tint} pattern={l.pattern} material={value.material} layout={value.layout} />
                    {t(l.labelKey, l.fallback)}
                  </button>
                );
              })}
            </div>
          )}
          <LayoutControls value={value} disabled={disabled} onLayout={onLayout} />
        </Row>
      )}

      {value.material && (
        <Row
          {...row('colour')}
          label={t('floorDetails.colour', 'Golvets färg')}
          value={paintLabel(value.paint) ?? (value.tint ? t('floorDetails.materialTone', 'materialets ton') : t('floorDetails.notChosen', 'inte valt'))}
          unset={!value.paint}
          swatch={value.tint ?? null}
        >
          <PaintPicker
            hex={value.tint}
            spec={value.paint}
            onHex={(hex) => onPaint(hex, value.paint)}
            onSpec={(spec) => onPaint(value.tint, spec)}
            onPaint={onPaint}
            disabled={disabled}
            testPrefix="room-floor-paint"
            expanded
          />
        </Row>
      )}

      <div data-testid="room-floor-state">
        <Row
          {...row('state')}
          label={t('floorDetails.stateRow', 'Åtgärd')}
          value={stateOption ? t(stateOption.labelKey, stateOption.fallback) : t('floorDetails.notGiven', 'inte angivet')}
          unset={!stateOption}
        >
          <div className="space-y-1">
            {FLOOR_STATES.map((s) => {
              const active = value.state === s.value;
              return (
                <button
                  key={s.value}
                  type="button"
                  disabled={disabled}
                  aria-pressed={active}
                  data-testid={`room-floor-state-${s.value}`}
                  // Clicking the active state clears it.
                  onClick={() => onState(active ? null : s.value)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-md border px-2.5 py-2 text-left hover:bg-gray-50 disabled:opacity-60',
                    active && 'border-primary bg-primary/5 ring-1 ring-primary'
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-gray-900">{t(s.labelKey, s.fallback)}</span>
                    <span className="block text-[11px] text-gray-500">{t(s.hintKey, s.hintFallback)}</span>
                  </span>
                  {active && <Check className="h-4 w-4 shrink-0 text-primary" />}
                </button>
              );
            })}
          </div>
        </Row>
      </div>

      <Row
        {...row('heating')}
        label={t('floorDetails.heating', 'Golvvärme')}
        value={value.heating ? t('common.yes', 'ja').toLowerCase() : t('common.no', 'nej').toLowerCase()}
        unset={!value.heating}
      >
        <label className="flex items-center justify-between gap-3 text-sm text-gray-800">
          <span className="flex items-center gap-2">
            <span className="inline-block h-3 w-5 rounded-sm border-2 border-dashed" style={{ borderColor: HEATING_STROKE }} />
            {heatingLabel}
          </span>
          <Switch checked={value.heating} disabled={disabled} onCheckedChange={onHeating} data-testid="room-floor-heating" />
        </label>
      </Row>
    </>
  );
}
