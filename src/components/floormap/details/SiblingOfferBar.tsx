/**
 * The offer line under a control after a change: "Samma färg på 3 andra
 * väggar i Kök? Ja · Välj…". Ja applies to all, Välj lists them with what
 * each has now, to tick. Never blocks; × or the next change makes it go.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { undo } from '../editor/core/executor';
import { acceptOffer, type SiblingOffer } from '../utils/siblings';

interface Props {
  offer: SiblingOffer;
  onDone: () => void;
}

export function SiblingOfferBar({ offer, onDone }: Props) {
  const { t } = useTranslation();
  const [choosing, setChoosing] = useState(false);
  const defaults = offer.targets.filter((x) => !x.unpicked).map((x) => x.id);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(defaults));

  const apply = (ids: string[] = defaults) => {
    const n = ids.length;
    acceptOffer(offer, ids);
    onDone();
    toast.success(t('siblings.applied', 'Ändrat på {{count}} till', { count: n }), {
      action: { label: t('common.undo', 'Ångra'), onClick: () => undo() },
    });
  };

  return (
    <div className="mt-2 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-2 text-xs" data-testid="sibling-offer">
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
        <p className="min-w-0 flex-1 text-gray-800">{t(offer.questionKey, offer.questionFallback, offer.values)}</p>
        <button
          type="button"
          onClick={onDone}
          aria-label={t('common.close', 'Stäng')}
          data-testid="sibling-offer-dismiss"
          className="-mr-1 -mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-gray-400 hover:bg-white hover:text-gray-600"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      {!choosing ? (
        <div className="mt-1.5 flex gap-1.5 pl-5">
          <button
            type="button"
            onClick={() => apply()}
            data-testid="sibling-offer-yes"
            className="h-7 rounded-md bg-primary px-3 font-medium text-primary-foreground hover:bg-primary/90"
          >
            {t('siblings.yes', 'Ja, alla')}
          </button>
          <button
            type="button"
            onClick={() => setChoosing(true)}
            data-testid="sibling-offer-choose"
            className="h-7 rounded-md border bg-white px-3 text-gray-700 hover:bg-gray-50"
          >
            {t('siblings.choose', 'Välj…')}
          </button>
        </div>
      ) : (
        <div className="mt-1.5 pl-5">
          <ul className="space-y-0.5">
            {offer.targets.map((target) => (
              <li key={target.id}>
                <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 hover:bg-white" data-testid="sibling-offer-item">
                  <input
                    type="checkbox"
                    checked={picked.has(target.id)}
                    onChange={(e) =>
                      setPicked((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.add(target.id);
                        else next.delete(target.id);
                        return next;
                      })
                    }
                    className="h-3.5 w-3.5 accent-[hsl(var(--primary))]"
                  />
                  <span className="min-w-0 flex-1 truncate text-gray-800">{target.label}</span>
                  <span className="shrink-0 truncate text-[11px] text-gray-500">{target.current}</span>
                </label>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={picked.size === 0}
            onClick={() => apply([...picked])}
            data-testid="sibling-offer-apply"
            className="mt-1.5 h-7 rounded-md bg-primary px-3 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {t('siblings.applyPicked', 'Använd på {{count}} valda', { count: picked.size })}
          </button>
        </div>
      )}
    </div>
  );
}
