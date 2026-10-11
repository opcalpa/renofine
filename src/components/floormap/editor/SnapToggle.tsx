/**
 * The magnet beside the zoom: one click turns snapping off (or back on), the
 * arrow beside it holds the two switches — walls and corners, objects edge
 * to edge. Holding Cmd/Ctrl still lets go for a single drag.
 */

import { useTranslation } from 'react-i18next';
import { ChevronDown, Magnet } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { useFloorMapStore } from '../store';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** `side`: where the switches open — up from the plan's bottom bar, down from the wall view's top bar. */
export function SnapToggle({ className, side = 'top' }: { className?: string; side?: 'top' | 'bottom' }) {
  const { t } = useTranslation();
  const walls = useFloorMapStore((s) => s.projectSettings.snapEnabled);
  const objects = useFloorMapStore((s) => s.projectSettings.objectSnapEnabled);
  const on = walls || objects;
  const holdKey = isMac ? 'Cmd' : 'Ctrl';

  const flip = () => {
    useFloorMapStore.getState().setSnap({ walls: !on, objects: !on });
    if (on) toast.info(t('snap.offToast', 'Snäpp av. När det är på: håll {{key}} för att släppa ett drag.', { key: holdKey }));
    else toast.success(t('snap.onToast', 'Snäpp på'));
  };

  return (
    <div className={cn('flex items-center rounded-lg border bg-white shadow-lg', className)} data-testid="snap-toggle">
      <button
        type="button"
        onClick={flip}
        aria-pressed={on}
        data-testid="snap-toggle-button"
        title={on ? t('snap.titleOn', 'Snäpp på · klicka för att stänga av ({{key}} släpper ett drag)', { key: holdKey }) : t('snap.titleOff', 'Snäpp av · klicka för att slå på')}
        className={cn(
          'flex h-9 w-9 items-center justify-center rounded-l-lg transition-colors hover:bg-gray-100',
          on ? 'text-primary' : 'text-gray-400'
        )}
      >
        <Magnet className="h-4 w-4" />
      </button>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            data-testid="snap-toggle-menu"
            aria-label={t('snap.settings', 'Snäppinställningar')}
            className="flex h-9 w-5 items-center justify-center rounded-r-lg border-l text-gray-500 hover:bg-gray-100"
          >
            <ChevronDown className="h-3 w-3" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" side={side} className="z-[300] w-64 p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{t('snap.title', 'Snäpp')}</p>
          <label className="flex items-center justify-between gap-3 py-1.5 text-sm">
            <span>
              <span className="block text-gray-900">{t('snap.walls', 'Väggar och hörn')}</span>
              <span className="block text-[11px] text-gray-500">{t('snap.wallsHint', 'Ändar, linjering, 45°, rutnät')}</span>
            </span>
            <Switch checked={walls} onCheckedChange={(v) => useFloorMapStore.getState().setSnap({ walls: v })} data-testid="snap-walls" />
          </label>
          <label className="flex items-center justify-between gap-3 py-1.5 text-sm">
            <span>
              <span className="block text-gray-900">{t('snap.objects', 'Objekt kant i kant')}</span>
              <span className="block text-[11px] text-gray-500">{t('snap.objectsHint', 'Mot grannar och väggyta, höjder i väggvyn')}</span>
            </span>
            <Switch checked={objects} onCheckedChange={(v) => useFloorMapStore.getState().setSnap({ objects: v })} data-testid="snap-objects" />
          </label>
          <p className="mt-2 border-t pt-2 text-[11px] text-gray-500">{t('snap.hold', 'Håll {{key}} medan du drar för att släppa en gång.', { key: holdKey })}</p>
        </PopoverContent>
      </Popover>
    </div>
  );
}
