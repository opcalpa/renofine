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
import { floorPatternFor, floorSwatchUrl } from '../canvas/utils/floorPattern';
import { Section } from './panelParts';

/** How a wooden floor is laid; stored as the floor_spec specification. */
export const LAYINGS: { pattern: FloorPatternId; spec: string; labelKey: string; fallback: string }[] = [
  { pattern: 'plank', spec: 'rak stav', labelKey: 'floorDetails.laying.plank', fallback: 'Rak stav' },
  { pattern: 'herringbone', spec: 'fiskben', labelKey: 'floorDetails.laying.herringbone', fallback: 'Fiskben' },
];
const WOOD = new Set(['parkett', 'laminat']);

export const Swatch = ({ tint, pattern, material, fill }: { tint: string | null; pattern: FloorPatternId | null; material?: string | null; fill?: string }) => {
  const piece = fill ? null : floorPatternFor(pattern, material);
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
}

interface FloorSpecSectionsProps {
  value: FloorSpecValue;
  disabled: boolean;
  onMaterial: (material: string | null) => void;
  onLaying: (laying: (typeof LAYINGS)[number]) => void;
  onState: (state: FloorState | null) => void;
  onHeating: (on: boolean) => void;
  heatingLabel: string;
}

export function FloorSpecSections({ value, disabled, onMaterial, onLaying, onState, onHeating, heatingLabel }: FloorSpecSectionsProps) {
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
                    <Swatch tint={value.tint} pattern={l.pattern} material={value.material} />
                    {t(l.labelKey, l.fallback)}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Section>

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
