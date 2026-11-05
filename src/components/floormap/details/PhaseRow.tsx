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

/** Two words under each choice: what picking it does (avskalningen 31 okt, kort 3). */
const NOTE: Record<Phase, { key: string; fallback: string }> = {
  existing: { key: 'phase.existingNote', fallback: 'står kvar' },
  demolish: { key: 'phase.demolishNote', fallback: 'räknas som rivning' },
  new: { key: 'phase.newNote', fallback: 'byggs nu' },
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
  // Without fasning nothing has a phase yet. The drawing treats it as standing, so the row says
  // "befintligt", greyed: 22 rows saying "inte valt" read as 22 faults (avskalningen 31 okt). No chip
  // is lit until someone picks one; picking switches fasning on.
  const unchosen = !phasing && current === 'existing' && !hostDemolished;

  const pick = (phase: Phase) => applyPhase(phaseable, phase);

  return (
    <Row
      id="phase"
      label={t('phase.row', 'Befintligt, rivs eller nytt')}
      value={
        unchosen
          ? t('phase.existing', 'Befintligt').toLowerCase()
          : current === 'existing' && hostDemolished
          ? t('phase.withWall', 'Rivs med väggen')
          : current
            ? t(LABEL[current].key, LABEL[current].fallback)
            : t('multiDetails.mixed', 'blandat')
      }
      unset={current === null || unchosen}
      swatch={current && !unchosen ? SWATCH[current] : undefined}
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
        notes={{
          existing: t(NOTE.existing.key, NOTE.existing.fallback),
          demolish: t(NOTE.demolish.key, NOTE.demolish.fallback),
          new: t(NOTE.new.key, NOTE.new.fallback),
        }}
        hint={t('phase.how', 'Befintligt ritas som vanligt, det som rivs streckat och det nya med kraftigare linje. Rivs och Nytt slår på fasningen i Visa, så planen visar före och efter.')}
      />
    </Row>
  );
}
