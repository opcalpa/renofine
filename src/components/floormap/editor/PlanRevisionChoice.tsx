/**
 * "Är det en ny version av <ritningen>?" in the drawing dialog: when a plan
 * comes in that looks like one already on the plan (the file name, or it lies
 * right on it), the person says whether it is a new version. Yes: the dialog
 * says in numbers what will change before anything does, and asks about the
 * scale first when every wall is off by the same factor.
 */

import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import type { IncomingPlan, RevisionPlan } from './planRevisionApply';
import { RevisionDiffPager } from './review/RevisionDiffPager';
import { changeCounts } from './planRevision';

export type ScaleAnswer = 'old' | 'new' | null;

/** The revision's changes as one line, each part only when it happens: "2 väggar flyttas, 1 ny vägg". */
export function revisionWhat(t: ReturnType<typeof useTranslation>['t'], c: { moved: number; added: number; removed: number; openingsMoved: number; openingsAdded: number; openingsRemoved: number; roomsAdded: number }): string {
  const parts = [
    c.moved && t('floormap.planRevision.wallsMoved', '{{count}} väggar flyttas eller får ny längd', { count: c.moved }),
    c.added && t('floormap.planRevision.wallsAdded', '{{count}} nya väggar', { count: c.added }),
    c.removed && t('floormap.planRevision.wallsRemoved', '{{count}} väggar tas bort', { count: c.removed }),
    c.openingsMoved && t('floormap.planRevision.openingsMoved', '{{count}} dörrar och fönster flyttas', { count: c.openingsMoved }),
    c.openingsAdded && t('floormap.planRevision.openingsAdded', '{{count}} nya dörrar och fönster', { count: c.openingsAdded }),
    c.openingsRemoved && t('floormap.planRevision.openingsRemoved', '{{count}} dörrar och fönster tas bort', { count: c.openingsRemoved }),
    c.roomsAdded && t('floormap.planRevision.roomsAdded', '{{count}} nya rum', { count: c.roomsAdded }),
  ].filter((p): p is string => typeof p === 'string');
  return parts.join(', ');
}

export const revisionCounts = (plan: RevisionPlan) => ({ ...changeCounts(plan.diff), roomsAdded: plan.roomsAdded.length });

export function PlanRevisionChoice({
  name,
  plan,
  incoming,
  asRevision,
  onAsRevision,
  scale,
  onScale,
  disabled,
}: {
  /** The drawing already on the plan. */
  name: string;
  plan: RevisionPlan;
  /** Rev B as read: where each difference lies, for the dock to show one at a time. */
  incoming: IncomingPlan;
  asRevision: boolean;
  onAsRevision: (yes: boolean) => void;
  scale: ScaleAnswer;
  onScale: (answer: Exclude<ScaleAnswer, null>) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  if (!plan.fits) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="plan-revision-no-fit">
        {t('floormap.planRevision.noFit', 'Den passar inte på "{{name}}", så den läggs in som en egen ritning.', { name })}
      </p>
    );
  }
  const f = plan.scaleFactor;
  const percent = f ? Math.round(Math.abs(f - 1) * 100) : 0;
  const counts = revisionCounts(plan);
  const what = revisionWhat(t, counts);
  return (
    <div className="space-y-3" data-testid="plan-revision">
      <p className="text-sm font-medium">{t('floormap.planRevision.question', 'Är det en ny version av "{{name}}"?', { name })}</p>
      <RadioGroup value={asRevision ? 'yes' : 'no'} onValueChange={(v) => onAsRevision(v === 'yes')} disabled={disabled} className="gap-2">
        <label className="flex items-start gap-2 text-sm">
          <RadioGroupItem value="yes" className="mt-0.5" data-testid="plan-revision-yes" />
          <span className="flex min-w-0 flex-col">
            <span>{t('floormap.planRevision.yes', 'Ja, uppdatera planen med den')}</span>
            <span className="text-xs text-muted-foreground">
              {t('floormap.planRevision.yesHint', 'Rummens namn, golv och kulörer står kvar. Det du själv har ändrat står kvar som du gjorde det.')}
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <RadioGroupItem value="no" className="mt-0.5" data-testid="plan-revision-no" />
          <span className="flex min-w-0 flex-col">
            <span>{t('floormap.planRevision.no', 'Nej, det är en annan ritning')}</span>
            <span className="text-xs text-muted-foreground">{t('floormap.planRevision.noHint', 'Den läggs in som en egen ritning, planen du har lämnas som den är')}</span>
          </span>
        </label>
      </RadioGroup>

      {asRevision && f && (
        <div className="space-y-2 border-l-2 border-foreground/30 pl-3 text-sm" data-testid="plan-revision-scale">
          <p>
            {f > 1
              ? t('floormap.planRevision.scaleLarger', 'Den nya versionen verkar {{percent}} % större i allt än planen. Skala om hela planen?', { percent })
              : t('floormap.planRevision.scaleSmaller', 'Den nya versionen verkar {{percent}} % mindre i allt än planen. Skala om hela planen?', { percent })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" className={cn('h-7 text-xs', scale === 'old' && 'border-foreground')} onClick={() => onScale('old')} disabled={disabled} data-testid="plan-revision-scale-old">
              {f > 1
                ? t('floormap.planRevision.scaleOldLarger', 'Ja, gör planen {{percent}} % större', { percent })
                : t('floormap.planRevision.scaleOldSmaller', 'Ja, gör planen {{percent}} % mindre', { percent })}
            </Button>
            <Button type="button" size="sm" variant="outline" className={cn('h-7 text-xs', scale === 'new' && 'border-foreground')} onClick={() => onScale('new')} disabled={disabled} data-testid="plan-revision-scale-new">
              {t('floormap.planRevision.scaleNew', 'Nej, läs den nya i planens storlek')}
            </Button>
          </div>
        </div>
      )}

      {asRevision && (!f || scale) && (
        <p className="text-sm" data-testid="plan-revision-summary">
          {what ? `${what.charAt(0).toUpperCase()}${what.slice(1)}.` : t('floormap.planRevision.nothing', 'Den nya versionen ser ut som planen: inget ändras.')}
          {counts.kept > 0 && ` ${t('floormap.planRevision.kept', '{{count}} saker du själv har ändrat står kvar som du gjorde dem.', { count: counts.kept })}`}
        </p>
      )}
      {asRevision && (!f || scale) && <RevisionDiffPager plan={plan} incoming={incoming} />}
    </div>
  );
}
