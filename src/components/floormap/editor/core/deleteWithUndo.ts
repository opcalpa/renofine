/**
 * Delete with feedback: the shapes go in one undo step and a toast says what
 * went, with an Ångra button — a delete that only makes things vanish leaves
 * the person wondering whether it was the click or a bug.
 */

import { toast } from 'sonner';
import i18n from '@/i18n/config';
import { useFloorMapStore } from '../../store';
import { execute } from './commands';
import { undo } from './executor';

export function deleteWithUndo(ids: string[]): void {
  const before = useFloorMapStore.getState().shapes;
  const targeted = before.filter((s) => ids.includes(s.id));
  execute('shape.delete', { ids });
  // A linked room goes through its confirmation dialog first: nothing removed yet.
  const after = useFloorMapStore.getState().shapes;
  if (targeted.length === 0 || after.length === before.length) return;
  const message =
    targeted.length === 1 && targeted[0].name?.trim()
      ? i18n.t('floormap.deletedNamed', '{{name}} borttaget', { name: targeted[0].name.trim() })
      : i18n.t('floormap.deletedCount', '{{count}} borttagna', { count: targeted.length });
  toast(message, {
    action: { label: i18n.t('common.undo', 'Ångra'), onClick: () => undo() },
  });
}
