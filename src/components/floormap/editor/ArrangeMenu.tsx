/**
 * "Ordna" for several selected objects: the right-click section and the
 * ⌥-shortcuts beside it, shared by the plan and the wall view. The work is
 * done by `arrange` (one undo step per action).
 */
import React, { useEffect } from 'react';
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
import { arrange, availableArrange, type ArrangeAction } from './objects/objectArrange';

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

function run(action: ArrangeAction, t: TFunction): boolean {
  const { shapes, selectedShapeIds } = useFloorMapStore.getState();
  const item = ITEMS.find((i) => i.action === action)!;
  const selected = selectedShapeIds.map((id) => shapes.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s);
  if (!availableArrange(selected, shapes).has(action)) return false;
  arrange(action, selectedShapeIds, shapes, t(item.labelKey, item.fallback));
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
      {ITEMS.filter((i) => available.has(i.action)).map(({ action, code, labelKey, fallback, Icon }) => (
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
