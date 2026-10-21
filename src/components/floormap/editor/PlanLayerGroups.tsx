/**
 * The groups in Visning: one tick per group (Inredning, Golv, El & tak, Mått,
 * Rityta) that turns everything in it off or on, and a small arrow that opens
 * the details, each with its own tick. A group partly on says "2 av 5".
 * Everything is read from `planLayers.ts`; this file only draws it.
 */

import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, ChevronRight, Minus } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { PLAN_LAYER_GROUPS, groupState, isDetailOn, setDetails, toggleGroup, type PlanDetail, type PlanLayerGroup, type PlanLayerGroupId } from './planLayers';

type Tick = boolean | 'mixed';

const TickBox = ({ state }: { state: Tick }) => (
  <span
    aria-hidden
    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border ${
      state === false ? 'border-gray-400 bg-white' : 'border-primary bg-primary text-primary-foreground'
    }`}
  >
    {state === true && <Check className="h-3 w-3" strokeWidth={2.5} />}
    {state === 'mixed' && <Minus className="h-3 w-3" strokeWidth={2.5} />}
  </span>
);

interface PlanLayerGroupsProps {
  /** Extra controls under a detail or a group when it is open (Måtten visar, täthet, enhet). */
  extras?: Partial<Record<string, ReactNode>>;
}

export const PlanLayerGroups = ({ extras = {} }: PlanLayerGroupsProps) => {
  const { t } = useTranslation();
  const settings = useFloorMapStore((s) => s.projectSettings);
  const [open, setOpen] = useState<Set<PlanLayerGroupId>>(new Set());

  const apply = (update: ReturnType<typeof toggleGroup>) => useFloorMapStore.getState().setProjectSettings(update);
  const flipGroup = (group: PlanLayerGroup) => apply(toggleGroup(useFloorMapStore.getState().projectSettings, group));
  const flipDetail = (detail: PlanDetail) => {
    const current = useFloorMapStore.getState().projectSettings;
    apply(setDetails(current, [detail], !isDetailOn(current, detail)));
  };
  const flipOpen = (id: PlanLayerGroupId) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="space-y-0.5" data-testid="plan-layer-groups">
      {PLAN_LAYER_GROUPS.map((group) => {
        const { on, total } = groupState(settings, group);
        const tick: Tick = on === total ? true : on === 0 ? false : 'mixed';
        const label = t(group.labelKey, group.label);
        const isOpen = open.has(group.id);
        return (
          <div key={group.id}>
            <div className="flex items-center gap-1">
              <button
                type="button"
                role="checkbox"
                aria-checked={tick === 'mixed' ? 'mixed' : tick}
                onClick={() => flipGroup(group)}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded px-1 py-1.5 text-left text-sm hover:bg-gray-50"
                data-testid={`plan-layer-group-${group.id}`}
              >
                <TickBox state={tick} />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {tick === 'mixed' && (
                  <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground" data-testid={`plan-layer-count-${group.id}`}>
                    {t('planLayers.count', '{{on}} av {{total}}', { on, total })}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => flipOpen(group.id)}
                aria-expanded={isOpen}
                aria-label={isOpen ? t('planLayers.hideDetails', 'Dölj detaljerna i {{group}}', { group: label }) : t('planLayers.showDetails', 'Välj vad i {{group}} som syns', { group: label })}
                title={isOpen ? t('planLayers.hideDetails', 'Dölj detaljerna i {{group}}', { group: label }) : t('planLayers.showDetails', 'Välj vad i {{group}} som syns', { group: label })}
                className="shrink-0 rounded p-1 text-muted-foreground hover:bg-gray-50 hover:text-foreground"
                data-testid={`plan-layer-expand-${group.id}`}
              >
                {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
            </div>
            {isOpen && (
              <div className="mb-1 ml-[1.1rem] border-l border-gray-200 pl-2.5">
                {group.details.map((detail) => {
                  const detailOn = isDetailOn(settings, detail);
                  return (
                    <div key={detail.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={detailOn}
                        onClick={() => flipDetail(detail)}
                        className="flex w-full items-start gap-2.5 rounded px-1 py-1 text-left hover:bg-gray-50"
                        data-testid={`plan-layer-detail-${detail.id}`}
                      >
                        <span className="mt-0.5">
                          <TickBox state={detailOn} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm">{t(detail.labelKey, detail.label)}</span>
                          <span className="block text-[11px] leading-snug text-muted-foreground">{t(detail.hintKey, detail.hint)}</span>
                        </span>
                      </button>
                      {extras[detail.id]}
                    </div>
                  );
                })}
                {extras[group.id]}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
