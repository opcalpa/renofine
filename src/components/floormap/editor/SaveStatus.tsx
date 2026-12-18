/**
 * One quiet word beside the zoom: whether the drawing is in the database.
 * Before this the owner only heard about saving when it failed, as a toast
 * every few seconds, and nothing at all when leaving with unsaved work.
 */

import { useTranslation } from 'react-i18next';
import { useEditorUiStore } from './state/uiStore';

export const SaveStatus = () => {
  const { t } = useTranslation();
  const saveState = useEditorUiStore((s) => s.saveState);

  const text = {
    saved: t('floormap.saveStatus.saved', 'Sparat'),
    pending: t('floormap.saveStatus.pending', 'Sparas strax'),
    saving: t('floormap.saveStatus.saving', 'Sparar…'),
    failed: t('floormap.saveStatus.failed', 'Inte sparat, försöker igen'),
    offline: t('floormap.saveStatus.offline', 'Inget nät, sparas här'),
  }[saveState];
  const title =
    saveState === 'failed'
      ? t(
          'floormap.saveStatus.failedHint',
          'Ritningen kunde inte sparas. Vi försöker igen var tionde sekund; stäng inte fliken förrän det står Sparat.'
        )
      : saveState === 'offline'
        ? t(
            'floormap.saveStatus.offlineHint',
            'Det du ritar sparas i den här webbläsaren och läggs in i projektet när du har nät igen.'
          )
        : t('floormap.saveStatus.hint', 'Allt du ritar sparas av sig självt.');

  return (
    <span
      data-testid="save-status"
      data-state={saveState}
      title={title}
      aria-live="polite"
      className={`select-none whitespace-nowrap text-xs ${saveState === 'failed' ? 'font-medium text-red-600' : 'text-gray-500'}`}
    >
      {text}
    </span>
  );
};
