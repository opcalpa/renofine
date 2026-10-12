/**
 * The floor facts a room and a floor zone share — material and laying, what
 * happens to the floor, underfloor heating — as the sections of Golvdetaljer.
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
import type { PaintSpec } from '@/lib/paintColour';
import { Section } from './panelParts';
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

export function FloorSpecSections({ value, disabled, onMaterial, onLaying, onState, onHeating, onLayout, onPaint, heatingLabel }: FloorSpecSectionsProps) {
  const { t } = useTranslation();
  return (
    <>
      <Section title={t('floorDetails.material', 'Golv')}>
        <div className="grid grid-cols-2 gap-1.5">
          {FLOOR_FINISH_CHOICES.map((choice) => {
            const look = floorFinishUpdates(choice.value);
            const active = value.material === choice.value;
            return (
              <button
                key={choice.value ?? 'none'}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                data-testid={`room-floor-material-${choice.value ?? 'none'}`}
                onClick={() => choice.value !== value.material && onMaterial(choice.value)}
                className={cn(
                  'flex h-9 min-w-0 items-center gap-2 rounded-md border px-2 text-left text-sm text-gray-800 hover:bg-gray-50 disabled:opacity-60',
                  active && 'border-primary bg-primary/5 ring-1 ring-primary'
                )}
              >
                <Swatch tint={look.surfaceTint ?? null} pattern={(look.surfacePattern as FloorPatternId) ?? null} material={choice.value} />
                <span className="truncate">{t(choice.labelKey, choice.fallback)}</span>
              </button>
            );
          })}
        </div>
        {value.material && WOOD.has(value.material) && (
          <div className="mt-3">
            <p className="mb-1.5 text-[11px] text-gray-500">{t('floorDetails.laying.title', 'Läggning')}</p>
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
          </div>
        )}
        {value.material && <LayoutControls value={value} disabled={disabled} onLayout={onLayout} />}
      </Section>

      {value.material && (
        <Section title={t('floorDetails.colour', 'Golvets färg')}>
          <PaintPicker
            hex={value.tint}
            spec={value.paint}
            onHex={(hex) => onPaint(hex, value.paint)}
            onSpec={(spec) => onPaint(value.tint, spec)}
            onPaint={onPaint}
            disabled={disabled}
            testPrefix="room-floor-paint"
          />
        </Section>
      )}

      <Section title={t('floorDetails.stateTitle', 'Vad händer med golvet')} testId="room-floor-state">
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
      </Section>

      <Section title={t('floorDetails.heating', 'Golvvärme')}>
        <label className="flex items-center justify-between gap-3 text-sm text-gray-800">
          <span className="flex items-center gap-2">
            <span className="inline-block h-3 w-5 rounded-sm border-2 border-dashed" style={{ borderColor: HEATING_STROKE }} />
            {heatingLabel}
          </span>
          <Switch checked={value.heating} disabled={disabled} onCheckedChange={onHeating} data-testid="room-floor-heating" />
        </label>
      </Section>
    </>
  );
}
