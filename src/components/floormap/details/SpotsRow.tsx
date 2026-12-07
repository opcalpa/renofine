/**
 * A spot track's spots (spot-track-count-and-switch-from-lamp): how many, and
 * the spacing that gives on this length. A set count stays when the track is
 * made longer — the spacing is what changes. Spots are bought one by one, so
 * the count also goes into Mängder.
 */

import { useTranslation } from 'react-i18next';
import { Minus, Plus } from 'lucide-react';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { trackSpots } from '../editor/objects/trackSpots';
import { spotHeads } from '../objectLibrary/grammar/lightRules';
import { Row } from './panelParts';

const MAX_SPOTS = 12;
/** A puck holds a few spots round its middle; more and it is a track. */
const MAX_PUCK = 4;

/** The spots in one Spot: one, or a puck (a round plate with two to four spots in it). */
export function PuckSpotsRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled?: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const n = spotHeads(typeof shape.metadata?.spots === 'number' ? (shape.metadata.spots as number) : undefined);
  const write = (spots: number) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, spots: spots > 1 ? spots : undefined } } });
  const step = 'flex h-8 w-8 items-center justify-center rounded-md border text-gray-700 hover:bg-gray-50 disabled:opacity-40';
  return (
    <Row
      id="object-spots"
      label={t('spots.row', 'Spottar')}
      value={n > 1 ? t('spots.puckValue', '{{count}} på en rund platta', { count: n }) : t('spots.single', '1')}
      open={open}
      onToggle={onToggle}
      hint={t('spots.puckHint', 'Fler än en spot blir en rund platta med spottarna i, en så kallad puck. Plattans storlek ändrar du under Mått.')}
    >
      <div className="flex items-center gap-2">
        <button type="button" className={step} disabled={disabled || n <= 1} onClick={() => write(n - 1)} aria-label={t('spots.fewer', 'En spot färre')} data-testid="spots-fewer">
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="w-8 text-center text-sm tabular-nums" data-testid="spots-count">{n}</span>
        <button type="button" className={step} disabled={disabled || n >= MAX_PUCK} onClick={() => write(n + 1)} aria-label={t('spots.more', 'En spot till')} data-testid="spots-more">
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </Row>
  );
}

export function SpotsRow({ shape, lengthMM, disabled, open, onToggle }: { shape: FloorMapShape; lengthMM: number; disabled?: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const set = typeof shape.metadata?.spots === 'number' ? (shape.metadata.spots as number) : undefined;
  const n = trackSpots(lengthMM, set);
  const spacing = Math.round(lengthMM / n).toLocaleString('sv-SE');
  const write = (spots: number | undefined) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, spots } } });
  const step = 'flex h-8 w-8 items-center justify-center rounded-md border text-gray-700 hover:bg-gray-50 disabled:opacity-40';
  return (
    <Row
      id="object-spots"
      label={t('spots.row', 'Spottar')}
      value={t('spots.value', '{{count}} · en per {{mm}} mm', { count: n, mm: spacing })}
      open={open}
      onToggle={onToggle}
      hint={
        set !== undefined
          ? t('spots.setHint', 'Antalet står kvar när skenan blir längre eller kortare; avståndet räknas om.')
          : t('spots.autoHint', 'Följer längden: en spot per 400 mm. Ändra antalet så står det kvar.')
      }
    >
      <div className="flex items-center gap-2">
        <button type="button" className={step} disabled={disabled || n <= 1} onClick={() => write(n - 1)} aria-label={t('spots.fewer', 'En spot färre')} data-testid="spots-fewer">
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="w-8 text-center text-sm tabular-nums" data-testid="spots-count">{n}</span>
        <button type="button" className={step} disabled={disabled || n >= MAX_SPOTS} onClick={() => write(n + 1)} aria-label={t('spots.more', 'En spot till')} data-testid="spots-more">
          <Plus className="h-3.5 w-3.5" />
        </button>
        {set !== undefined && !disabled && (
          <button type="button" className="ml-auto text-xs text-gray-600 underline" onClick={() => write(undefined)} data-testid="spots-auto">
            {t('spots.auto', 'En per 400 mm')}
          </button>
        )}
      </div>
    </Row>
  );
}
