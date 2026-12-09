/**
 * "Gör till en möbel" / "Dela upp möbeln": the same row in the plan's ⋯ and the
 * 3D menu (vyn är en vinkel, 30 nov). Skivor and objects become one unit that
 * moves, copies and opens as one; a click on any part selects the whole.
 * Loose shapes (rectangles, lines) keep the plan's wording: they are no möbel.
 */
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Group, Ungroup } from 'lucide-react';
import { toast } from 'sonner';
import type { FloorMapShape } from '../../types';
import { execute } from '../core/commands';
import { undo } from '../core/executor';
import { isGroupable } from '../core/selectionOps';
import { isSizedObject } from './objectSize';

export function groupState(selected: FloorMapShape[]): 'group' | 'ungroup' | null {
  const groupIds = new Set(selected.map((s) => s.groupId).filter(Boolean));
  const coherent = selected.length > 1 && groupIds.size === 1 && selected.every((s) => !!s.groupId);
  if (coherent) return 'ungroup';
  return selected.filter(isGroupable).length >= 2 ? 'group' : null;
}

export function groupLabel(selected: FloorMapShape[], t: TFunction): { title: string; ungroup: string; name?: string } {
  const furniture = selected.length > 0 && selected.every(isSizedObject);
  return furniture
    ? {
        title: t('floormap.selection.groupFurniture', 'Gör till en möbel (flyttas och kopieras som en)'),
        ungroup: t('floormap.selection.ungroupFurniture', 'Dela upp möbeln i sina delar'),
        name: t('floormap.selection.furnitureName', 'Egen möbel'),
      }
    : {
        title: t('floormap.selection.groupTitle', 'Gör markeringen till ett eget objekt'),
        ungroup: t('floormap.selection.ungroup', 'Dela upp objektet'),
      };
}

/**
 * Group or ungroup, and say what happened with the way back (3D-ronden 8 dec, b-70: nothing showed that it took).
 * One function for every way in, the plan's ⋯ as well as the menu (provlistan 9 dec: the plan's ⋯ said nothing).
 */
export function groupOrUngroup(ids: string[], ungroup: boolean, label: ReturnType<typeof groupLabel>, t: TFunction): void {
  execute(ungroup ? 'selection.ungroup' : 'selection.group', { ids, ...(ungroup || !label.name ? {} : { name: label.name }) });
  const n = ids.length;
  toast.success(
    ungroup
      ? t('floormap.selection.ungroupedToast', 'Uppdelad i sina {{n}} delar', { n })
      : label.name
        ? t('floormap.selection.groupedFurnitureToast', '{{n}} delar är nu en möbel: ett klick markerar hela', { n })
        : t('floormap.selection.groupedToast', '{{n}} delar är nu ett objekt', { n }),
    { action: { label: t('common.undo', 'Ångra'), onClick: () => undo() } }
  );
}

interface Props {
  selected: FloorMapShape[];
  className: string;
  onDone?: () => void;
}

export function GroupButton({ selected, className, onDone }: Props) {
  const { t } = useTranslation();
  const label = groupLabel(selected, t);
  const state = groupState(selected);
  if (!state) return null;
  const ungroup = state === 'ungroup';
  const Icon = ungroup ? Ungroup : Group;
  return (
    <button
      className={className}
      data-testid={ungroup ? 'ungroup-shapes' : 'group-shapes'}
      onClick={() => {
        groupOrUngroup(selected.map((s) => s.id), ungroup, label, t);
        onDone?.();
      }}
    >
      <Icon className="h-4 w-4" />
      {ungroup ? label.ungroup : label.title}
    </button>
  );
}
