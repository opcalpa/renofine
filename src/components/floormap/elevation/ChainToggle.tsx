/**
 * The wall view's rail button for the chain over the units (F217): the chain
 * was there (eb102df5) but nobody found it, because nothing said it existed.
 * The button names it, its tooltip says what it shows, and on a wall with no
 * units yet it says how to get one instead of doing nothing.
 */

import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/** A dimension line with ticks, in the drawing's own hairline. */
function ChainIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden>
      <path d="M3 14h18M3 10v8M10 11v6M21 10v8" />
      <path d="M5 6h4M14 6h5" strokeWidth={1} />
    </svg>
  );
}

export function ChainToggle({
  on,
  hasUnits,
  onToggle,
  onNoUnits,
}: {
  on: boolean;
  hasUnits: boolean;
  onToggle: () => void;
  onNoUnits: () => void;
}) {
  const { t } = useTranslation();
  const title = !hasUnits
    ? t('elevationChain.titleEmpty', 'Måttkedja över skåpen: visar varje skåps bredd och glappen till hörnen när det står skåp på väggen')
    : on
      ? t('elevationChain.titleOn', 'Måttkedja över skåpen: varje skåps bredd och glappen till hörnen. Klicka = dölj den')
      : t('elevationChain.titleOff', 'Måttkedja över skåpen är dold. Klicka = visa den');
  return (
    <button
      type="button"
      data-testid="elevation-chain-toggle"
      aria-pressed={hasUnits && on}
      title={title}
      aria-label={t('elevationChain.label', 'Måttkedja över skåpen')}
      className={cn(
        'flex h-10 w-10 items-center justify-center rounded-lg transition-colors',
        hasUnits && on ? 'bg-gray-100 text-gray-900' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
      )}
      onClick={() => {
        if (!hasUnits) {
          toast(t('elevationChain.noUnits', 'Måttkedjan visas när det står skåp på väggen. Välj ett skåp i listan och klicka på väggen.'));
          onNoUnits();
          return;
        }
        onToggle();
      }}
    >
      <ChainIcon />
    </button>
  );
}
