/**
 * "Mängder för hela planen" with the firm's own prices (beslut 4 nov § 2): every room's articles, priced from
 * the firm's price list (or, in the example and her own sheet, the prices typed in this browser), summed for
 * the whole home. Only the firm sees kronor; a homeowner sees the quantities alone (27 okt § 7).
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useIsProfessional } from '@/hooks/useIsProfessional';
import { useDemoPriceList, usePriceList } from '@/lib/priceList';
import { articleLine, articleSum } from '@/lib/priceListCore';
import type { FloorMapShape } from '../types';
import { getAdminDefaults } from '../canvas/constants';
import { planRooms } from '../editor/takeoff/planTakeoff';
import { roomTakeoff } from '../editor/takeoff/roomTakeoff';
import { worktopTakeoff } from '../editor/takeoff/worktopTakeoff';
import { roomArticleWants } from '../editor/takeoff/roomArticles';

const kr = (v: number) => `${v.toLocaleString('sv-SE', { maximumFractionDigits: 0 })} kr`;

function demoLooksAsFirm(): boolean {
  try {
    return localStorage.getItem('demo_view_role') !== 'homeowner';
  } catch {
    return true;
  }
}

export function PlanPriceSum({ shapes, planId, projectId }: { shapes: FloorMapShape[]; planId: string | null; projectId: string | null }) {
  const { t } = useTranslation();
  const { user } = useAuthSession();
  const { isProfessional, loading } = useIsProfessional();
  const demo = !projectId;
  const firm = demo ? (user ? isProfessional : demoLooksAsFirm()) : isProfessional;
  const real = usePriceList(projectId, !demo && isProfessional);
  const inTab = useDemoPriceList();
  const list = demo ? inTab : real;

  const wants = useMemo(() => {
    const height = getAdminDefaults().wallHeightMM;
    return planRooms(shapes, planId).flatMap((room) =>
      roomArticleWants(roomTakeoff(room, shapes, height), shapes, worktopTakeoff(room, shapes))
    );
  }, [shapes, planId]);

  if (!firm || (user && loading) || !list.ready || wants.length === 0) return null;
  const sum = articleSum(wants.map((w) => articleLine(list.index, w.kind, w.key, w.quantity, w.unit)));

  return (
    <div className="rounded-md border px-3 py-2.5 text-[13px]" data-testid="plan-price-sum">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-gray-700">{t('planTakeoff.priceSum', 'Med dina priser, hela bostaden')}</span>
        <span className="font-medium tabular-nums text-gray-900">
          {kr(sum.totalExVat)} <span className="text-[11px] font-normal text-gray-500">{t('articles.exVatShort', 'ex moms')}</span>
        </span>
      </div>
      <p className="mt-1 text-[11px] text-gray-500">
        {sum.unpriced > 0
          ? t('planTakeoff.priceSumUnpriced', '{{count}} rader saknar pris. Skriv priset under Artiklar i ett rum, så räknas det med här.', { count: sum.unpriced })
          : t('planTakeoff.priceSumAll', 'Alla rader har ett pris ur din prislista.')}
      </p>
    </div>
  );
}
