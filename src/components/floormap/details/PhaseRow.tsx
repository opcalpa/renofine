/**
 * "Fas" in Vägg-, Objekt- och Öppningsdetaljer and the multi panel: stays,
 * is torn out or is built new, for one shape or all selected at once, as one
 * undo step. Picking Rivs or Nytt on a plan without fasning switches it on:
 * the choice would otherwise change nothing you can see.
 */

import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { commonPhase, isPhaseable, PHASE_STYLE, type Phase } from '../editor/phase';
import { applyPhase } from '../editor/phaseAction';
import { usePlanPhasing } from '../editor/phaseState';
import { Choice, Row } from './panelParts';

const LABEL: Record<Phase, { key: string; fallback: string }> = {
  existing: { key: 'phase.existing', fallback: 'Befintligt' },
  demolish: { key: 'phase.demolish', fallback: 'Rivs' },
  new: { key: 'phase.new', fallback: 'Nytt' },
};

const HINT: Record<Phase, { key: string; fallback: string }> = {
  existing: { key: 'phase.existingHint', fallback: 'Befintligt: står kvar, ritas som vanligt.' },
  demolish: { key: 'phase.demolishHint', fallback: 'Rivs: ritas streckad, räknas som rivning.' },
  new: { key: 'phase.newHint', fallback: 'Nytt: byggs nu, ritas med kraftigare linje.' },
};

/** A small picture of the line itself, in the row's swatch spot. */
const SWATCH: Record<Phase, string> = {
  existing: PHASE_STYLE.existingWallFill,
  demolish: 'repeating-linear-gradient(90deg, #1f2328 0 4px, transparent 4px 7px) center / 100% 2px no-repeat, #ffffff',
  new: '#1f2328',
};

export function PhaseRow({
  shapes,
  disabled,
  open,
  onToggle,
  hostDemolished,
}: {
  shapes: FloorMapShape[];
  disabled?: boolean;
  open: boolean;
  onToggle: (id: string) => void;
  /** A door in a wall that is torn out goes with it, unless it is set otherwise. */
  hostDemolished?: boolean;
}) {
  const { t } = useTranslation();
  const phasing = usePlanPhasing();
  const phaseable = shapes.filter(isPhaseable);
  if (phaseable.length === 0) return null;
  const current = commonPhase(phaseable);
  // Without fasning nothing has a phase yet: a shelf just drawn is not "Befintligt" (two reviewers,
  // våg 4). Only a phase someone set is shown; picking one switches fasning on.
  const unchosen = !phasing && current === 'existing' && !hostDemolished;

  const pick = (phase: Phase) => applyPhase(phaseable, phase);

  return (
    <Row
      id="phase"
      label={t('phase.row', 'Befintligt, rivs eller nytt')}
      value={
        unchosen
          ? t('phase.notChosen', 'inte valt')
          : current === 'existing' && hostDemolished
          ? t('phase.withWall', 'Rivs med väggen')
          : current
            ? t(LABEL[current].key, LABEL[current].fallback)
            : t('multiDetails.mixed', 'blandat')
      }
      unset={current === null || unchosen}
      swatch={current && !unchosen ? SWATCH[current] : null}
      open={open}
      onToggle={onToggle}
    >
      <Choice
        label={t('phase.question', 'Vad händer med den i ombyggnaden?')}
        options={(['existing', 'demolish', 'new'] as const).map((p) => ({ value: p, label: t(LABEL[p].key, LABEL[p].fallback) }))}
        value={unchosen ? null : current}
        onPick={pick}
        disabled={disabled}
        testPrefix="phase"
      />
      <ul className="mt-2 space-y-0.5 text-[11px] text-gray-500" data-testid="phase-hints">
        {(['existing', 'demolish', 'new'] as const).map((p) => (
          <li key={p} className={p === current ? 'text-gray-800' : undefined}>
            {t(HINT[p].key, HINT[p].fallback)}
          </li>
        ))}
      </ul>
    </Row>
  );
}
