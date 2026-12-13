/**
 * "Se över ritningen": one line at the top of the legend dock while the plan has
 * something the planner can now do better (review/planReview.ts). Closed it says
 * how many; open, the questions one at a time and the small things in one row.
 * Only an import's own small sure things are righted on their own (tidyAfterImport),
 * and nothing pops up when the plan opens.
 */

import { RenaidaMark } from '@/components/renaida/RenaidaMark';
import { sortAdded } from '../../import/sortAdded';
import { useAddStore } from '../../import/addStore';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { useFloorMapStore } from '../../store';
import { planReview, SMALL_KINDS, type Finding } from './planReview';
import { canUndoTidy, dismissFinding, fixAll, fixFinding, showFinding, undoTidy } from './reviewActions';

const NO_DISMISSED: string[] = [];

/** The plan in view's findings, the dismissed ones left out. */
export function usePlanReview(): Finding[] {
  const shapes = useDeferredValue(useFloorMapStore((s) => s.shapes));
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const dismissed = useFloorMapStore((s) => s.plans.find((p) => p.id === s.currentPlanId)?.viewSettings?.reviewDismissed ?? NO_DISMISSED);
  return useMemo(() => planReview(shapes, planId, dismissed), [shapes, planId, dismissed]);
}

/** What the open list shows: each question, and the small things as one row when there are several. */
const shownCount = (findings: Finding[]) => {
  const small = findings.filter((f) => SMALL_KINDS.includes(f.kind)).length;
  return findings.length - small + Math.min(small, 1);
};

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
          {t('planReview.count', '{{count}} saker att se över', { count: shownCount(findings) })}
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
 * The list itself (UX-rond 4 dec, sketch accepted 6 dec): the questions first, one at a time, the biggest first
 * (a wall a metre thick before a corner a hair open); then the small sure things in one row, opened with Visa;
 * last what the import righted itself. In the legend dock's row, and as the import dock's last page.
 */
export function PlanReviewList({ findings }: { findings: Finding[] }) {
  const { t } = useTranslation();
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const tidied = useFloorMapStore((s) => s.plans.find((p) => p.id === s.currentPlanId)?.viewSettings?.reviewTidied);
  const [at, setAt] = useState(0);
  const [smallOpen, setSmallOpen] = useState(false);
  const [tidiedOpen, setTidiedOpen] = useState(false);
  const questions = findings.filter((f) => !SMALL_KINDS.includes(f.kind));
  const small = findings.filter((f) => SMALL_KINDS.includes(f.kind));
  const q = questions[Math.min(at, questions.length - 1)];
  const fixable = small.filter((f) => f.fix).length;
  return (
    <div className="max-h-80 overflow-y-auto py-1">
      {q && (
        <div data-testid="plan-review-question">
          <FindingRow f={q} planId={planId} />
          {questions.length > 1 && (
            <div className="flex items-center gap-2 px-3 pb-1.5 text-[11px] text-gray-500">
              <span data-testid="plan-review-question-count">{t('planReview.questionOf', '{{n}} av {{count}}', { n: questions.indexOf(q) + 1, count: questions.length })}</span>
              <button type="button" className={ACTION} onClick={() => setAt((questions.indexOf(q) + 1) % questions.length)} data-testid="plan-review-next">
                {t('planReview.next', 'Nästa')} ›
              </button>
            </div>
          )}
        </div>
      )}
      {small.length === 1 && <FindingRow f={small[0]} planId={planId} />}
      {small.length > 1 && (
        <div className={q ? 'border-t' : ''} data-testid="plan-review-small">
          <div className="flex items-center gap-2 px-3 py-1.5">
            <span className="flex-1 text-gray-800">{t('planReview.smallCount', { count: small.length, defaultValue_one: '1 småsak att rätta', defaultValue_other: '{{count}} småsaker att rätta' })}</span>
            {fixable > 0 && (
              <button
                type="button"
                className={`${ACTION} text-gray-900 underline decoration-gray-300 underline-offset-2`}
                onClick={() => fixAll(planId)}
                title={t('planReview.fixAllTitle', 'Sluter hörn, slår ihop väggar i rad, rätar sneda väggar och tar bort väggbitar. Ett Ångra tar tillbaka allt.')}
                data-testid="plan-review-fix-all"
              >
                {t('planReview.fixAllShort', 'Rätta alla')}
              </button>
            )}
            <button type="button" className={ACTION} onClick={() => setSmallOpen((o) => !o)} aria-expanded={smallOpen} data-testid="plan-review-small-show">
              {smallOpen ? t('planReview.hide', 'Dölj') : t('planReview.showAll', 'Visa')}
            </button>
          </div>
          {smallOpen && small.map((f) => <FindingRow key={f.id} f={f} planId={planId} indent />)}
        </div>
      )}
      {!!tidied?.count && (
        <div className="border-t" data-testid="plan-review-tidied">
          <div className="flex items-center gap-2 px-3 py-1.5">
            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
            <span className="flex-1 text-gray-700">{t('planReview.tidied', { count: tidied.count, defaultValue_one: '1 småsak rättad', defaultValue_other: '{{count}} småsaker rättade' })}</span>
            <button type="button" className={ACTION} onClick={() => setTidiedOpen((o) => !o)} aria-expanded={tidiedOpen}>
              {tidiedOpen ? t('planReview.hide', 'Dölj') : t('planReview.showAll', 'Visa')}
            </button>
            {canUndoTidy() && (
              <button type="button" className={ACTION} onClick={undoTidy} data-testid="plan-review-tidied-undo">
                {t('common.undo', 'Ångra')}
              </button>
            )}
          </div>
          {tidiedOpen && (
            <ul className="px-3 pb-2 pl-8 text-[11px] leading-relaxed text-gray-500">
              {Object.entries(tidied.kinds).map(([kind, n]) => (
                <li key={kind}>{t(`planReview.tidiedKind.${kind}`, TIDIED_TEXT[kind] ?? '{{count}}', { count: n })}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/** What each kind of small thing the import righted is said as, in the tidied row's Visa. */
const TIDIED_TEXT: Record<string, string> = {
  corner: '{{count}} hörn slutna',
  inline: '{{count}} väggar i bitar ihopslagna',
  stub: '{{count}} väggbitar borttagna',
  slant: '{{count}} väggar rätade, de stod lite snett',
};

/** One finding: what it is, and Visa var · Rätta (or what Rätta does) · Låt vara. */
function FindingRow({ f, planId, indent = false }: { f: Finding; planId: string | null; indent?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className={`${indent ? 'pl-6 pr-3' : 'px-3'} py-1.5`} data-testid="plan-review-item" data-kind={f.kind}>
      <p className="leading-snug text-gray-800">{t(f.text.key, f.text.fallback, f.text.vars)}</p>
      <div className="-ml-1.5 mt-1 flex flex-wrap gap-1">
        <button type="button" className={ACTION} onClick={() => showFinding(f)} data-testid="plan-review-show">
          {t('planReview.show', 'Visa var')}
        </button>
        {f.addPhotos && <AddPhotosButton />}
        {f.choices?.map((c, i) => (
          <button
            key={i}
            type="button"
            className={`${ACTION} text-gray-900 underline decoration-gray-300 underline-offset-2`}
            onClick={() => fixFinding({ ...f, fix: c.fix, done: c.done })}
            data-testid="plan-review-choice"
          >
            {t(c.text.key, c.text.fallback, c.text.vars)}
          </button>
        ))}
        {f.fix && (
          <button type="button" className={`${ACTION} text-gray-900 underline decoration-gray-300 underline-offset-2`} onClick={() => fixFinding(f)} data-testid="plan-review-fix">
            {f.fixText ? t(f.fixText.key, f.fixText.fallback, f.fixText.vars) : t('planReview.fix', 'Rätta')}
          </button>
        )}
        <button type="button" className={ACTION} onClick={() => dismissFinding(planId, f.id)} data-testid="plan-review-dismiss">
          {t('planReview.dismiss', 'Låt vara')}
        </button>
      </div>
    </div>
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
