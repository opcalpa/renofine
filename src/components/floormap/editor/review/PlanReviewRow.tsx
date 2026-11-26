/**
 * "Se över ritningen": one line at the top of the legend dock while the plan has
 * something the planner can now do better (review/planReview.ts). Closed it says
 * how many; open, one row per finding with Visa, Rätta and Låt vara. Nothing is
 * righted on its own and nothing pops up when the plan opens.
 */

import { RenaidaMark } from '@/components/renaida/RenaidaMark';
import { sortAdded } from '../../import/sortAdded';
import { useAddStore } from '../../import/addStore';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useFloorMapStore } from '../../store';
import { FIX_ALL_KINDS, planReview, type Finding } from './planReview';
import { dismissFinding, fixAll, fixFinding, showFinding } from './reviewActions';

const NO_DISMISSED: string[] = [];

/** The plan in view's findings, the dismissed ones left out. */
export function usePlanReview(): Finding[] {
  const shapes = useDeferredValue(useFloorMapStore((s) => s.shapes));
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const dismissed = useFloorMapStore((s) => s.plans.find((p) => p.id === s.currentPlanId)?.viewSettings?.reviewDismissed ?? NO_DISMISSED);
  return useMemo(() => planReview(shapes, planId, dismissed), [shapes, planId, dismissed]);
}

const ACTION = 'rounded px-1.5 py-0.5 text-[11px] font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900';

export function PlanReviewRow({ findings }: { findings: Finding[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (findings.length === 0) return null;
  const Chevron = open ? ChevronDown : ChevronUp;

  return (
    <div className="border-b last:border-b-0" data-testid="plan-review">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-gray-50"
        data-testid="plan-review-toggle"
      >
        <RenaidaMark />
        <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{t('planReview.title', 'Se över ritningen')}</span>
        <span className="text-gray-700" data-testid="plan-review-count">
          {t('planReview.count', '{{count}} saker att se över', { count: findings.length })}
        </span>
        <Chevron className="ml-auto h-3.5 w-3.5 shrink-0 text-gray-500" />
      </button>
      {open && (
        <div className="border-t">
          <PlanReviewList findings={findings} />
        </div>
      )}
    </div>
  );
}

/**
 * The list itself: Rätta alla on top, then one row per finding. In the legend dock's row, and as the import
 * dock's last page when an import ends with things to tidy (avskalningen kort 4: one place to look).
 */
export function PlanReviewList({ findings }: { findings: Finding[] }) {
  const { t } = useTranslation();
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const fixable = findings.filter((f) => f.fix && FIX_ALL_KINDS.includes(f.kind)).length;
  return (
    <>
      <p className="px-3 pt-2 text-[11px] leading-snug text-gray-500">
        {t('planReview.intro', 'Jag såg det här på ritningen. Inget ändras förrän du trycker Rätta, och Ångra tar tillbaka det.')}
      </p>
      {/* Most of the list is the import's own tidying: one click takes it all (avskalningen kort 4). */}
      {fixable > 1 && (
        <div className="px-3 pt-2">
          <button
            type="button"
            className="rounded-md border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-900 hover:bg-gray-50"
            onClick={() => fixAll(planId)}
            title={t('planReview.fixAllTitle', 'Sluter hörn, slår ihop väggar i rad, tar bort väggbitar och döljer bilden under planen. Ett Ångra tar tillbaka allt.')}
            data-testid="plan-review-fix-all"
          >
            {t('planReview.fixAll', 'Rätta alla ({{count}})', { count: fixable })}
          </button>
        </div>
      )}
      <ul className="max-h-64 overflow-y-auto py-1">
        {findings.map((f) => (
          <li key={f.id} className="px-3 py-1.5" data-testid="plan-review-item" data-kind={f.kind}>
            <p className="leading-snug text-gray-800">{t(f.text.key, f.text.fallback, f.text.vars)}</p>
            <div className="-ml-1.5 mt-1 flex flex-wrap gap-1">
              <button type="button" className={ACTION} onClick={() => showFinding(f)} data-testid="plan-review-show">
                {t('planReview.show', 'Visa var')}
              </button>
              {f.addPhotos && <AddPhotosButton />}
              {f.fix && (
                <button type="button" className={`${ACTION} text-gray-900 underline decoration-gray-300 underline-offset-2`} onClick={() => fixFinding(f)} data-testid="plan-review-fix">
                  {t('planReview.fix', 'Rätta')}
                </button>
              )}
              <button
                type="button"
                className={ACTION}
                onClick={() => dismissFinding(planId, f.id)}
                data-testid="plan-review-dismiss"
              >
                {t('planReview.dismiss', 'Låt vara')}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Lägg in foton: the file chooser, then the same sorting as Lägg in (photos of rooms go room by room). */
function AddPhotosButton() {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={`${ACTION} text-gray-900 underline decoration-gray-300 underline-offset-2`} onClick={() => input.current?.click()} data-testid="plan-review-add-photos">
        {t('planReview.addPhotos', 'Lägg in foton')}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/*,.heic,.heif"
        className="hidden"
        data-testid="plan-review-photos-file"
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (!files.length) return;
          // Picked as photos of rooms: a picture here is not asked about.
          const { sorted } = await sortAdded(files, true);
          useAddStore.getState().open(sorted.map((f) => (f.kind === 'drawing' ? { ...f, kind: 'photos' as const } : f)));
        }}
      />
    </>
  );
}
