/**
 * Rivs and Nytt one click away (phasing-existing-demolish-new, beslut a): in
 * the wall's floating bar as two toggles, and in the right-click menu as three
 * rows that say what each does. A pressed toggle pressed again sets the wall
 * back to befintligt. Same action as the details row: one undo step, and
 * fasning switches on when it was off.
 */

import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { commonPhase, isPhaseable, type Phase } from './phase';
import { applyPhase } from './phaseAction';

const TOGGLE_CLASS =
  'flex h-8 items-center rounded-md px-2 text-xs font-medium transition-colors hover:bg-gray-100 hover:text-gray-900';

/** Two toggles for the wall's bar: "Rivs" and "Nytt". */
export function PhaseToggles({ shapes }: { shapes: FloorMapShape[] }) {
  const { t } = useTranslation();
  const phaseable = shapes.filter(isPhaseable);
  if (!phaseable.length) return null;
  const current = commonPhase(phaseable);
  const toggle = (phase: Phase) => applyPhase(phaseable, current === phase ? 'existing' : phase);
  const items: { phase: Phase; label: string; hint: string }[] = [
    {
      phase: 'demolish',
      label: t('phase.toolbarDemolish', 'Rivs'),
      hint: current === 'demolish'
        ? t('phase.toolbarDemolishOff', 'Rivs. Klicka för att låta den stå kvar')
        : t('phase.toolbarDemolishHint', 'Rivs: ritas streckad, räknas som rivning i Mängder'),
    },
    {
      phase: 'new',
      label: t('phase.toolbarNew', 'Nytt'),
      hint: current === 'new'
        ? t('phase.toolbarNewOff', 'Nytt. Klicka för att göra den befintlig igen')
        : t('phase.toolbarNewHint', 'Nytt: byggs nu, ritas svart'),
    },
  ];
  return (
    <>
      <div className="mx-0.5 h-5 w-px bg-gray-200" />
      {items.map(({ phase, label, hint }) => (
        <button
          key={phase}
          type="button"
          className={`${TOGGLE_CLASS} ${current === phase ? 'bg-gray-100 text-gray-900 ring-1 ring-gray-300' : 'text-gray-600'}`}
          aria-pressed={current === phase}
          title={hint}
          data-testid={`toolbar-phase-${phase}`}
          onClick={() => toggle(phase)}
        >
          {current === phase && <Check className="mr-1 h-3.5 w-3.5" />}
          {label}
        </button>
      ))}
    </>
  );
}

/** Three rows for the right-click menu, the current one ticked. */
export function PhaseMenuItems({ shapes, itemClass, onDone }: { shapes: FloorMapShape[]; itemClass: string; onDone: () => void }) {
  const { t } = useTranslation();
  const phaseable = shapes.filter(isPhaseable);
  if (!phaseable.length) return null;
  const current = commonPhase(phaseable);
  const rows: { phase: Phase; label: string }[] = [
    { phase: 'demolish', label: t('phase.menuDemolish', 'Rivs: ritas streckad, räknas som rivning i Mängder') },
    { phase: 'new', label: t('phase.menuNew', 'Nytt: byggs nu, ritas svart') },
    { phase: 'existing', label: t('phase.menuExisting', 'Befintligt: står kvar') },
  ];
  return (
    <>
      <div className="my-1 h-px bg-gray-100" />
      {rows.map(({ phase, label }) => (
        <button
          key={phase}
          type="button"
          className={itemClass}
          data-testid={`context-phase-${phase}`}
          aria-checked={current === phase}
          role="menuitemradio"
          onClick={() => {
            if (current !== phase) applyPhase(phaseable, phase);
            onDone();
          }}
        >
          <Check className={`h-4 w-4 shrink-0 ${current === phase ? '' : 'invisible'}`} />
          {label}
        </button>
      ))}
      <div className="my-1 h-px bg-gray-100" />
    </>
  );
}
