/**
 * The plan's autosave, for the views that are not the plan (the wall view and 3D).
 * Each of the three views is mounted alone, so exactly one autosave owns the drawing
 * at a time: a change in the wall view is saved the way a change on the plan is,
 * 2,5 s after it, at once for a deletion, and flushed when the tab closes.
 * Nobody has to press Spara in one view but not the other (Carl 4 nov).
 */

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAutosave } from './useAutosave';
import { useEditorUiStore } from '../state/uiStore';

export function ViewAutosave({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const save = useAutosave({ enabled, onFailure: () => toast.error(t('floormap.saveFailed', 'Kunde inte spara planritningen')) });
  // ⌘S in the wall view saves now, through the same queue.
  useEffect(() => {
    if (!enabled) return;
    useEditorUiStore.getState().setSaveNow(save);
    return () => useEditorUiStore.getState().setSaveNow(null);
  }, [enabled, save]);
  return null;
}
