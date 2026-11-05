/**
 * Artiklar (takeoff-from-the-drawing steg 3, company-price-list-articles): under the room's Mängder,
 * every thing the drawing asks a firm to sell (floor, tiles, paint, skirting, plinth, worktop and
 * each object sort) with its quantity and the firm's own price. A price typed here is saved in the
 * firm's price list, so the next project and the quote already know it ("koppla före skapa").
 *
 * The price boxes sit behind "Sätt à-priser ▾" (avskalningen kort 6): the drawing's question is "how much",
 * so closed the firm sees only the sum and how many lines lack a price; the choice is remembered.
 *
 * A homeowner sees the quantities without prices. In the example project (or her own sheet) a visitor who looks as a
 * firm can type prices too; they stay in this browser, since nobody owns the demo.
 */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useIsProfessional } from '@/hooks/useIsProfessional';
import { useDemoPriceList, usePointRates, usePriceList } from '@/lib/priceList';
import { articleLine, articleSum, parsePrice, type ArticleLine, type PriceUnit } from '@/lib/priceListCore';
import { tradePoints } from '@/lib/pointEstimate';
import type { FloorMapShape } from '../types';
import type { RoomTakeoff } from '../editor/takeoff/roomTakeoff';
import type { WorktopTakeoff } from '../editor/takeoff/worktopTakeoff';
import { pointWork, roomArticleWants, type ArticleWant, type PointWork } from '../editor/takeoff/roomArticles';

const kr = (v: number) => `${v.toLocaleString('sv-SE', { maximumFractionDigits: 2 })} kr`;
const num = (v: number) => v.toLocaleString('sv-SE', { maximumFractionDigits: 1 });

const PRICES_OPEN_KEY = 'rf.articles.pricesOpen';
const readPricesOpen = () => {
  try {
    return localStorage.getItem(PRICES_OPEN_KEY) === '1';
  } catch {
    return false;
  }
};

function demoLooksAsFirm(): boolean {
  try {
    return localStorage.getItem('demo_view_role') !== 'homeowner';
  } catch {
    return true;
  }
}

interface RoomArticlesProps {
  takeoff: RoomTakeoff;
  kitchen: WorktopTakeoff | null;
  shapes: FloorMapShape[];
  /** null in the example project (the planner writes nothing there). */
  projectId: string | null;
}

export function RoomArticles({ takeoff, kitchen, shapes, projectId }: RoomArticlesProps) {
  const { t } = useTranslation();
  const { user } = useAuthSession();
  const { isProfessional, loading } = useIsProfessional();
  const demo = !projectId;
  const firm = demo ? (user ? isProfessional : demoLooksAsFirm()) : isProfessional;
  const real = usePriceList(projectId, !demo && isProfessional);
  const inTab = useDemoPriceList();
  const list = demo ? inTab : real;
  const rates = usePointRates(!demo && isProfessional);
  const wants = useMemo(() => roomArticleWants(takeoff, shapes, kitchen), [takeoff, shapes, kitchen]);
  const [pricesOpen, setPricesOpen] = useState(readPricesOpen);
  const togglePrices = () => {
    const next = !pricesOpen;
    setPricesOpen(next);
    try {
      localStorage.setItem(PRICES_OPEN_KEY, next ? '1' : '0');
    } catch {
      // A private window keeps the choice for this panel only.
    }
  };

  const unitText = (unit: PriceUnit) => (unit === 'm2' ? 'm²' : unit === 'st' ? t('takeoff.pcs', 'st') : unit);
  const nameOf = (w: ArticleWant) => t(w.nameKey, w.name);
  // The row says what the quantity covers; the price list keeps the plain name.
  const titleOf = (w: ArticleWant) => {
    if (!w.detail) return nameOf(w);
    const { key, fallback, vars, band } = w.detail;
    const words = t(key, fallback, { ...vars, ...(band ? { band: t(band.key, band.fallback).toLocaleLowerCase() } : {}) });
    return `${nameOf(w)} ${words}`;
  };

  if (wants.length === 0 || (user && loading)) return null;

  if (!firm) {
    return (
      <div className="mt-3 border-t pt-3" data-testid="room-articles">
        <Heading title={t('articles.title', 'Artiklar')} aside={t('articles.countsOnly', 'antal ur ritningen')} />
        <ul className="space-y-1 text-[12px]">
          {wants.map((w) => (
            <li key={`${w.kind}:${w.key}`} className="flex items-baseline justify-between gap-3" data-testid={`room-article-${w.kind}-${w.key}`}>
              <span className="text-gray-700">{titleOf(w)}</span>
              <span className="tabular-nums text-gray-900">{`${num(w.quantity)} ${unitText(w.unit)}`}</span>
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-[11px] text-gray-500">
          {t('articles.homeownerHelp', 'Priserna sätter firman som lämnar offert. Mängderna följer med när du delar ritningen.')}
        </p>
      </div>
    );
  }

  if (!list.ready) return null;
  const lines = wants.map((w) => ({ ...w, line: articleLine(list.index, w.kind, w.key, w.quantity, w.unit) }));
  const sum = articleSum(lines.map((l) => l.line));
  const counts = takeoff.objects.map((o) => ({ def: o.defId, count: o.count }));
  const work = rates
    ? [
        pointWork('electrical', tradePoints(counts, 'electrical').points, rates.electricalHoursPerPoint, rates.hourlyRate),
        pointWork('plumbing', tradePoints(counts, 'plumbing').points, rates.plumbingHoursPerPoint, rates.hourlyRate),
      ].filter((w): w is PointWork => !!w)
    : [];

  const commit = async (w: ArticleWant, text: string) => {
    const price = parsePrice(text);
    if (price === undefined) {
      toast.error(t('articles.badPrice', 'Skriv priset som ett tal, till exempel 450'));
      return;
    }
    if (price === (list.index.get(`${w.kind}:${w.key}`)?.unitPriceExVat ?? null)) return;
    const name = nameOf(w);
    try {
      await list.save({ kind: w.kind, key: w.key, title: name, unit: w.unit, unitPriceExVat: price });
      if (demo) return;
      toast.success(
        price === null
          ? t('articles.cleared', 'Priset för {{name}} är borttaget ur prislistan', { name })
          : t('articles.saved', '{{name}}: {{price}} sparat i prislistan', { name, price: kr(price) })
      );
    } catch (error) {
      console.error('Failed to save price:', error);
      toast.error(t('articles.saveFailed', 'Kunde inte spara priset'));
    }
  };

  const sumRow = (
    <div className="flex items-baseline justify-between text-[12px]" data-testid="room-articles-sum">
      <span className="text-gray-700">{t('articles.sum', 'Summa ex moms')}</span>
      <span className="tabular-nums text-gray-900">{kr(sum.totalExVat)}</span>
    </div>
  );
  const toggle = (
    <button
      type="button"
      onClick={togglePrices}
      aria-expanded={pricesOpen}
      data-testid="room-articles-prices-toggle"
      className="mt-1.5 flex items-center gap-1 text-[11px] text-gray-600 underline decoration-dotted underline-offset-2 hover:text-gray-900"
    >
      {sum.unpriced > 0
        ? t('articles.setPricesMissing', 'Sätt à-priser ({{count}} saknar pris)', { count: sum.unpriced })
        : t('articles.setPrices', 'Sätt à-priser')}
      <ChevronDown className={cn('h-3 w-3 transition-transform', pricesOpen && 'rotate-180')} />
    </button>
  );

  if (!pricesOpen) {
    return (
      <div className="mt-3 border-t pt-3" data-testid="room-articles">
        {sumRow}
        {toggle}
      </div>
    );
  }

  return (
    <div className="mt-3 border-t pt-3" data-testid="room-articles">
      {toggle}
      <div className="mt-2">
        <Heading title={t('articles.title', 'Artiklar')} aside={t('articles.exVat', 'à-pris ex moms')} />
      </div>
      <ul className="space-y-2 text-[12px]">
        {lines.map((l) => (
          <ArticleRow
            key={`${l.kind}:${l.key}`}
            title={titleOf(l)}
            line={l.line}
            unitText={unitText(l.unit)}
            onCommit={(text) => commit(l, text)}
          />
        ))}
      </ul>
      <div className="mt-2 border-t pt-2">{sumRow}</div>
      <p className="mt-1.5 text-[11px] text-gray-500" data-testid="room-articles-help">
        {demo
          ? t('articles.demoHelp', 'Utan konto finns priserna bara i den här webbläsaren. Med ett konto sparas de i din prislista och följer med till nästa projekt och offerten.')
          : sum.unpriced > 0
            ? t('articles.unpriced', '{{count}} rader saknar pris. Skriv ett pris så sparas det i din prislista och följer med till nästa projekt och offerten.', { count: sum.unpriced })
            : t('articles.help', 'Priserna ligger i din prislista och följer med till nästa projekt och offerten.')}
      </p>
      {work.length > 0 && (
        <div className="mt-3 border-t pt-2" data-testid="room-articles-points">
          <dl className="space-y-1 text-[12px]">
            {work.map((w) => (
              <div key={w.trade} className="flex items-baseline justify-between gap-3">
                <dt className="text-gray-700">
                  {w.trade === 'electrical' ? t('articles.electrical', 'El, uppskattat') : t('articles.plumbing', 'VVS, uppskattat')}
                </dt>
                <dd className="text-right tabular-nums text-gray-900">{kr(w.totalExVat)}</dd>
              </div>
            ))}
          </dl>
          {work.map((w) => (
            <p key={w.trade} className="text-[11px] tabular-nums text-gray-500">
              {t('articles.pointMath', '{{points}} punkter × {{hours}} h × {{rate}} = {{hoursTotal}} h', {
                points: w.points,
                hours: num(w.hoursPerPoint),
                rate: `${kr(w.hourlyRate)}/h`,
                hoursTotal: num(w.hours),
              })}
            </p>
          ))}
          <p className="mt-1 text-[11px] text-gray-500">
            {t('articles.pointHelp', 'Räknat på de punkter som står i rummet, inte med i summan ovan. Timmar per punkt och timpris ändrar du under Profil.')}
          </p>
        </div>
      )}
    </div>
  );
}

function Heading({ title, aside }: { title: string; aside: string }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between text-[12px]">
      <span className="font-medium text-gray-700">{title}</span>
      <span className="text-[11px] text-gray-500">{aside}</span>
    </div>
  );
}

function ArticleRow({ title, line, unitText, onCommit }: { title: string; line: ArticleLine; unitText: string; onCommit: (text: string) => void }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (line.unitPriceExVat === null ? '' : String(line.unitPriceExVat).replace('.', ','));
  return (
    <li className="flex items-center gap-3" data-testid={`room-article-${line.kind}-${line.key}`}>
      <div className="min-w-0 flex-1">
        <div className="text-gray-700 leading-snug">{title}</div>
        <div className="truncate text-[11px] tabular-nums text-gray-500">
          {`${num(line.quantity)} ${unitText}`}
          {line.unitPriceExVat !== null && line.totalExVat !== null && ` × ${kr(line.unitPriceExVat)} = ${kr(line.totalExVat)}`}
        </div>
      </div>
      <input
        type="text"
        inputMode="decimal"
        value={shown}
        placeholder={t('articles.pricePerUnit', 'kr/{{unit}}', { unit: unitText })}
        aria-label={t('articles.priceFor', 'Pris för {{name}}, kr ex moms', { name: title })}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== null) onCommit(draft);
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') setDraft(null);
        }}
        className="h-7 w-20 shrink-0 rounded border border-gray-200 px-1.5 text-right text-[12px] tabular-nums focus:border-gray-400 focus:outline-none"
        data-testid="room-article-price"
      />
    </li>
  );
}
