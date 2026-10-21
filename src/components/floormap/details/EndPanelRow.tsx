/**
 * "Täcksida" on a kitchen unit at the free end of its run: the panel is
 * suggested (drawn in the wall view and 3D) and switched off per end here.
 * Only ends that stand free are offered; one against a wall or the next unit
 * has nothing to cover.
 */

import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { cn } from '@/lib/utils';
import { unitEndPanels } from '../elevation/endPanelsOfPlan';
import type { PanelSide } from '../elevation/endPanels';
import { Row } from './panelParts';

interface Props {
  shape: FloorMapShape;
  disabled: boolean;
  open: boolean;
  onToggle: (id: string) => void;
}

export function EndPanelRow({ shape, disabled, open, onToggle }: Props) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const plan = shapes.filter((s) => !s.planId || !shape.planId || s.planId === shape.planId);
  const { free, on } = unitEndPanels(shape, plan);
  if (!free.length) return null;

  const sideLabel = (side: PanelSide) => t(`endPanels.${side}`, side === 'left' ? 'Vänster ände' : 'Höger ände');
  const toggle = (side: PanelSide) => {
    const current = (shape.metadata?.endPanels as Partial<Record<PanelSide, boolean>> | undefined) ?? {};
    const next = { ...current };
    if (on.includes(side)) next[side] = false;
    else delete next[side];
    execute('shape.update', {
      id: shape.id,
      updates: { metadata: { ...shape.metadata, endPanels: Object.keys(next).length ? next : undefined } },
    });
  };

  const value = on.length ? on.map((s) => sideLabel(s).toLowerCase()).join(' · ') : t('endPanels.none', 'ingen');

  return (
    <Row id="object-end-panels" label={t('endPanels.row', 'Täcksida')} value={value} unset={!on.length} open={open} onToggle={onToggle}>
      <p className="text-[11px] text-gray-500">
        {t('endPanels.hint', 'Skivan på sidan av sista skåpet i raden, 19 mm, lika hög som skåpet. Föreslås där raden slutar fritt; klicka för att ta bort eller sätta tillbaka.')}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {free.map((side) => (
          <button
            key={side}
            type="button"
            disabled={disabled}
            aria-pressed={on.includes(side)}
            onClick={() => toggle(side)}
            data-testid={`end-panel-${side}`}
            className={cn(
              'h-7 rounded-full border px-2.5 text-xs transition-colors',
              on.includes(side)
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-gray-200 text-gray-700 hover:border-gray-400 hover:bg-gray-50',
            )}
          >
            {sideLabel(side)}
          </button>
        ))}
      </div>
    </Row>
  );
}
