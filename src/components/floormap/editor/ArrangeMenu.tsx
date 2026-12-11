/**
 * "Ordna" for several selected objects: the right-click section and the
 * ⌥-shortcuts beside it, shared by the plan and the wall view. The work is
 * done by `arrange` (one undo step per action).
 */
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { toast } from 'sonner';
import {
  AlignHorizontalDistributeCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignHorizontalSpaceAround,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Paintbrush,
  PanelTop,
} from 'lucide-react';
import { useFloorMapStore } from '../store';
import { arrange, availableArrange, currentGap, type ArrangeAction } from './objects/objectArrange';

const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform);

const ITEMS: Array<{
  action: ArrangeAction;
  code: string;
  labelKey: string;
  fallback: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { action: 'align-left', code: 'KeyA', labelKey: 'arrange.alignLeft', fallback: 'Samma vänsterkant', Icon: AlignHorizontalJustifyStart },
  { action: 'align-right', code: 'KeyD', labelKey: 'arrange.alignRight', fallback: 'Samma högerkant', Icon: AlignHorizontalJustifyEnd },
  { action: 'align-bottom', code: 'KeyS', labelKey: 'arrange.alignBottom', fallback: 'Samma höjd över golv', Icon: AlignVerticalJustifyEnd },
  { action: 'align-top', code: 'KeyW', labelKey: 'arrange.alignTop', fallback: 'Samma överkant', Icon: AlignVerticalJustifyStart },
  { action: 'distribute', code: 'KeyH', labelKey: 'arrange.distribute', fallback: 'Fördela jämnt', Icon: AlignHorizontalSpaceAround },
  { action: 'flush', code: 'KeyK', labelKey: 'arrange.flush', fallback: 'Kant i kant', Icon: AlignHorizontalDistributeCenter },
  { action: 'match', code: 'KeyM', labelKey: 'arrange.match', fallback: 'Som den första', Icon: Paintbrush },
  { action: 'fill-above', code: 'KeyU', labelKey: 'arrange.fillAbove', fallback: 'Överskåp över raden', Icon: PanelTop },
];

const shortcutText = (code: string) => `${isMac ? '⌥' : 'Alt+'}${code.slice(3)}`;

function run(action: ArrangeAction, t: TFunction, gapMM?: number): boolean {
  const { shapes, selectedShapeIds } = useFloorMapStore.getState();
  const item = ITEMS.find((i) => i.action === action)!;
  const selected = selectedShapeIds.map((id) => shapes.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s);
  if (!availableArrange(selected, shapes).has(action)) return false;
  arrange(action, selectedShapeIds, shapes, t(item.labelKey, item.fallback), gapMM);
  return true;
}

/** The ⌥-shortcuts. Mount once per view that edits objects. */
export function useArrangeShortcuts(enabled = true) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)) return;
      const item = ITEMS.find((i) => i.code === e.code);
      if (!item || useFloorMapStore.getState().selectedShapeIds.length < 2) return;
      e.preventDefault();
      if (run(item.action, t)) return;
      if (item.action === 'fill-above') {
        toast.message(t('arrange.fillAboveNone', 'Inget att fylla'), {
          description: t('arrange.fillAboveNoneHint', 'Raden har redan något ovanför, eller markeringen är inga köksskåp mot en vägg.'),
        });
        return;
      }
      toast.message(t('arrange.notHere', 'Går inte med den här markeringen'), {
        description: t('arrange.notHereHint', 'Ordna i rad kräver att alla står på samma vägg eller alla står fritt; fördela kräver minst tre.'),
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, t]);
}

/** The "Ordna" section of a right-click menu; renders nothing unless it applies. */
export function ArrangeMenuItems({ itemClass, onDone }: { itemClass: string; onDone: () => void }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const ids = useFloorMapStore((s) => s.selectedShapeIds);
  const selected = ids.map((id) => shapes.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s);
  const available = availableArrange(selected, shapes);
  if (!available.size) return null;
  return (
    <>
      {ITEMS.filter((i) => available.has(i.action)).map(({ action, code, labelKey, fallback, Icon }) => action === 'distribute' ? (
        <DistributeRow key={action} itemClass={itemClass} label={t(labelKey, fallback)} Icon={Icon} shortcut={shortcutText(code)} onDone={onDone} />
      ) : (
        <button
          key={action}
          type="button"
          className={itemClass}
          data-testid={`arrange-${action}`}
          onClick={() => {
            run(action, t);
            onDone();
          }}
        >
          <Icon className="h-4 w-4" />
          {t(labelKey, fallback)}
          <span className="ml-auto text-[10px] uppercase text-gray-400">{shortcutText(code)}</span>
        </button>
      ))}
      <div className="my-1 h-px bg-gray-100" />
    </>
  );
}

/**
 * "Fördela jämnt" with the gap beside it (Carl 11 dec): a click spreads them evenly between the ends; a typed gap and
 * Enter keeps the first selected where it is and lines the rest up from it with that much free between each.
 */
function DistributeRow({ itemClass, label, Icon, shortcut, onDone }: {
  itemClass: string;
  label: string;
  Icon: React.FC<{ className?: string }>;
  shortcut: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const ids = useFloorMapStore((s) => s.selectedShapeIds);
  const now = currentGap(ids, shapes);
  const [typed, setTyped] = useState('');
  const apply = () => {
    const mm = Number(typed.replace(',', '.').replace(/\s/g, ''));
    if (!typed.trim() || !Number.isFinite(mm) || mm < 0) return;
    run('distribute', t, Math.round(mm));
    onDone();
  };
  return (
    <div className="flex items-center">
      <button
        type="button"
        className={`${itemClass} flex-1`}
        data-testid="arrange-distribute"
        onClick={() => {
          run('distribute', t);
          onDone();
        }}
      >
        <Icon className="h-4 w-4" />
        <span className="whitespace-nowrap">{label}</span>
        <span className="ml-auto pl-1 text-[10px] uppercase text-gray-400">{shortcut}</span>
      </button>
      <label
        className="mr-2 flex shrink-0 items-center gap-0.5 text-[11px] text-gray-500"
        title={t('arrange.gapHint', 'Skriv mellanrummet och tryck Enter: den du markerade först står still')}
      >
        <input
          data-testid="arrange-distribute-gap"
          inputMode="numeric"
          className="w-12 rounded border border-gray-200 px-1 py-0.5 text-right text-xs text-gray-900 tabular-nums focus:border-[#2563eb] focus:outline-none"
          placeholder={now !== null ? String(now) : t('arrange.gapPlaceholder', 'mellanrum')}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Escape') return;
            e.stopPropagation();
            if (e.key === 'Enter') apply();
          }}
        />
      </label>
    </div>
  );
}
