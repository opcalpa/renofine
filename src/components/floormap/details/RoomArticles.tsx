/**
 * Artiklar (BACKLOG company-price-list-articles): under the room's Mängder,
 * what the drawing counted at the firm's own prices. A price typed here is
 * saved in the firm's price list, so the next project and the quote already
 * know it. Only for a professional; a homeowner never sees prices here.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useIsProfessional } from '@/hooks/useIsProfessional';
import { usePriceList } from '@/lib/priceList';
import { articleLine, articleSum, parsePrice, type ArticleLine, type PriceKind, type PriceUnit } from '@/lib/priceListCore';
import type { RoomTakeoff } from '../editor/takeoff/roomTakeoff';

const kr = (v: number) => `${v.toLocaleString('sv-SE', { maximumFractionDigits: 2 })} kr`;
const qty = (v: number, unit: PriceUnit, pcs: string) =>
  `${v.toLocaleString('sv-SE', { maximumFractionDigits: 1 })} ${unit === 'm2' ? 'm²' : unit === 'st' ? pcs : unit}`;

interface Wanted {
  kind: PriceKind;
  key: string;
  title: string;
  quantity: number;
  unit: PriceUnit;
}

export function RoomArticles({ takeoff, projectId }: { takeoff: RoomTakeoff; projectId: string | null }) {
  const { t } = useTranslation();
  const { isProfessional } = useIsProfessional();
  const { index, ready, save } = usePriceList(projectId, isProfessional && !!projectId);
  if (!isProfessional || !ready) return null;

  const wanted: Wanted[] = [
    { kind: 'work' as const, key: 'floor_sqm', title: t('articles.floor', 'Golv'), quantity: takeoff.floorSqm, unit: 'm2' as const },
    ...(takeoff.faces.length
      ? [
          { kind: 'work' as const, key: 'wall_sqm', title: t('articles.wall', 'Vägg'), quantity: takeoff.wallNetSqm, unit: 'm2' as const },
          { kind: 'work' as const, key: 'skirting_m', title: t('articles.skirting', 'Golvlist'), quantity: takeoff.skirtingMm / 1000, unit: 'm' as const },
        ]
      : []),
    ...takeoff.objects.map((o) => ({ kind: 'object' as const, key: o.defId, title: t(o.nameKey, o.name), quantity: o.count, unit: 'st' as const })),
  ].filter((w) => w.quantity > 0);
  const lines = wanted.map((w) => ({ ...w, line: articleLine(index, w.kind, w.key, w.quantity, w.unit) }));
  const sum = articleSum(lines.map((l) => l.line));

  const commit = async (w: Wanted, text: string) => {
    const price = parsePrice(text);
    if (price === undefined) {
      toast.error(t('articles.badPrice', 'Skriv priset som ett tal, till exempel 450'));
      return;
    }
    if (price === (index.get(`${w.kind}:${w.key}`)?.unitPriceExVat ?? null)) return;
    try {
      await save({ kind: w.kind, key: w.key, title: w.title, unit: w.unit, unitPriceExVat: price });
      toast.success(
        price === null
          ? t('articles.cleared', 'Priset för {{name}} är borttaget ur prislistan', { name: w.title })
          : t('articles.saved', '{{name}}: {{price}} sparat i prislistan', { name: w.title, price: kr(price) })
      );
    } catch (error) {
      console.error('Failed to save price:', error);
      toast.error(t('articles.saveFailed', 'Kunde inte spara priset'));
    }
  };

  return (
    <div className="mt-3 border-t pt-3" data-testid="room-articles">
      <div className="mb-1.5 flex items-baseline justify-between text-[12px]">
        <span className="font-medium text-gray-700">{t('articles.title', 'Med dina priser')}</span>
        <span className="text-[11px] text-gray-500">{t('articles.exVat', 'à-pris ex moms')}</span>
      </div>
      <ul className="space-y-2 text-[12px]">
        {lines.map((l) => (
          <ArticleRow key={`${l.kind}:${l.key}`} title={l.title} line={l.line} onCommit={(text) => commit(l, text)} />
        ))}
      </ul>
      <div className="mt-2 flex items-baseline justify-between border-t pt-2 text-[12px]" data-testid="room-articles-sum">
        <span className="text-gray-700">{t('articles.sum', 'Summa ex moms')}</span>
        <span className="tabular-nums text-gray-900">{kr(sum.totalExVat)}</span>
      </div>
      <p className="mt-1.5 text-[11px] text-gray-500">
        {sum.unpriced > 0
          ? t('articles.unpriced', '{{count}} rader saknar pris. Skriv ett pris så sparas det i din prislista och följer med till nästa projekt och offerten.', { count: sum.unpriced })
          : t('articles.help', 'Priserna ligger i din prislista och följer med till nästa projekt och offerten.')}
      </p>
    </div>
  );
}

function ArticleRow({ title, line, onCommit }: { title: string; line: ArticleLine; onCommit: (text: string) => void }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (line.unitPriceExVat === null ? '' : String(line.unitPriceExVat).replace('.', ','));
  return (
    <li className="flex items-center gap-3" data-testid={`room-article-${line.kind}-${line.key}`}>
      <div className="min-w-0 flex-1">
        <div className="truncate text-gray-700">{title}</div>
        <div className="truncate text-[11px] tabular-nums text-gray-500">
          {qty(line.quantity, line.unit, t('takeoff.pcs', 'st'))}
          {line.unitPriceExVat !== null && line.totalExVat !== null && ` × ${kr(line.unitPriceExVat)} = ${kr(line.totalExVat)}`}
        </div>
      </div>
      <input
        type="text"
        inputMode="decimal"
        value={shown}
        placeholder={t('articles.pricePlaceholder', 'pris')}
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
