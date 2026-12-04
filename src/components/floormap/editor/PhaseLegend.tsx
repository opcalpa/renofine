/**
 * The fasning legend in Teckenförklaring: what dashed and black mean, for the
 * customer who never opens Visning. Shown while the plan has fasning on and
 * something on it is torn out or new.
 */

import type { ReactNode } from 'react';
import { REACH_CLASS, reachProps } from './legendReach';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../store';
import { PHASE_STYLE, isPhaseable, phaseOf, type Phase } from './phase';
import { usePlanPhaseStage, usePlanPhasing } from './phaseState';

/** A short piece of wall in each phase's line, as the plan draws it. */
const Swatch = ({ phase }: { phase: Phase }) => (
  <svg width="32" height="12" viewBox="0 0 32 12" className="mt-0.5 shrink-0" aria-hidden>
    {phase === 'demolish' ? (
      <>
        {[4, 9, 14, 19, 24, 29].map((x) => (
          <line key={x} x1={x - 3} y1="9" x2={x + 3} y2="3" stroke="#9a9ea3" strokeWidth="0.6" />
        ))}
        <rect x="0.75" y="2.75" width="30.5" height="6.5" fill="none" stroke={PHASE_STYLE.demolishInk} strokeWidth="1" strokeDasharray={PHASE_STYLE.demolishDashPx.join(' ')} />
      </>
    ) : (
      <rect
        x="0.5"
        y="2.5"
        width="31"
        height="7"
        fill={phase === 'new' ? PHASE_STYLE.newWallFill : PHASE_STYLE.existingWallFill}
        stroke={phase === 'new' ? PHASE_STYLE.newWallFill : PHASE_STYLE.existingWallEdge}
        strokeWidth="1"
      />
    )}
  </svg>
);

/** What on the plan is in a phase: the row's way in. */
const shapesInPhase = (phase: Phase) => {
  const s = useFloorMapStore.getState();
  return s.shapes.filter((x) => (!s.currentPlanId || !x.planId || x.planId === s.currentPlanId) && isPhaseable(x) && phaseOf(x) === phase).map((x) => x.id);
};

export function usePhaseLegend(): ReactNode {
  const { t } = useTranslation();
  const phasing = usePlanPhasing();
  const stage = usePlanPhaseStage();
  const used = useFloorMapStore((s) => {
    const on = s.shapes.filter((x) => (!s.currentPlanId || !x.planId || x.planId === s.currentPlanId) && isPhaseable(x));
    return `${on.some((x) => phaseOf(x) === 'demolish') ? 'd' : ''}${on.some((x) => phaseOf(x) === 'new') ? 'n' : ''}`;
  });
  if (!phasing || !used) return null;

  const rows: { phase: Phase; label: string; hint: string }[] = [
    { phase: 'existing', label: t('phase.existing', 'Befintligt'), hint: t('phase.legendExisting', 'grått: står kvar') },
    { phase: 'demolish', label: t('phase.demolish', 'Rivs'), hint: t('phase.legendDemolish', 'streckat: tas bort') },
    { phase: 'new', label: t('phase.new', 'Nytt'), hint: t('phase.legendNew', 'svart: byggs nytt') },
    // Only what the stage draws: the rivningsplan has no new, the finished layout nothing torn out.
  ].filter((r) => (stage === 'before' ? r.phase !== 'new' : stage === 'after' ? r.phase !== 'demolish' : true)) as { phase: Phase; label: string; hint: string }[];
  return (
    <ul className="space-y-1.5 px-3 py-2.5" data-testid="phase-legend">
      {rows.map((r) => (
        <li key={r.phase} className={`flex items-start gap-2 ${REACH_CLASS}`} {...reachProps(() => shapesInPhase(r.phase), `phase-legend-${r.phase}`)}>
          <Swatch phase={r.phase} />
          <span className="text-gray-900">
            {r.label} <span className="text-gray-500">· {r.hint}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
