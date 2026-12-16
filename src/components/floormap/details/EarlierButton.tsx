/**
 * Tidigare in a thing's details panel (Carl 16 dec: "borde inte versionshistorik finnas inne på objektets
 * detaljpanel?", "som en knapp bara eller något väldigt yteffektivt?"): Ångra's arrow ↶ in the panel's header, beside
 * ×, with how many earlier states there are. It shows only when there is something to go back to, and opens the same
 * list as the menu (editor/earlier/EarlierMenuRow.tsx) over the panel, so it never takes a row. In the header because
 * going back puts the whole thing back, not one of its measures.
 */
import { useTranslation } from 'react-i18next';
import { Undo2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { FloorMapShape } from '../types';
import { EarlierList, useEarlier } from '../editor/earlier/EarlierMenuRow';

const ITEM = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-100';

export function EarlierButton({ shape }: { shape: FloorMapShape }) {
  const { t } = useTranslation();
  const { count } = useEarlier([shape]);
  if (!count) return null;
  const title = t('floormap.earlier.buttonTitle', 'Tidigare: titta på eller sätt tillbaka bara den här ({{count}} lägen)', { count });
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={title}
          title={title}
          data-testid="details-earlier-open"
          className="flex h-8 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs text-gray-500 tabular-nums hover:bg-gray-100 hover:text-gray-900"
        >
          <Undo2 className="h-4 w-4" />
          {count}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-1" data-testid="details-earlier">
        <p className="px-2 pb-1 pt-1.5 text-xs font-medium text-gray-900">{t('floormap.earlier.row', 'Tidigare')}</p>
        <EarlierList selected={[shape]} itemClass={ITEM} />
      </PopoverContent>
    </Popover>
  );
}
