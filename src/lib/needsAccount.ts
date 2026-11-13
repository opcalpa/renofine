/**
 * A button pressed without an account (the example project, a signed-out tab) says why nothing
 * happened, instead of returning in silence: "+ Arbete" in the demo left the text in the field and
 * did nothing (blind review 22 okt). For actions a person takes, never for loading on mount.
 */
import i18n from '@/i18n/config';
import { isOwnSheet } from '@/components/floormap/editor/sync/demoDraft';
import { toast } from 'sonner';

/** Asks the page to open "Spara din ritning" (ProjectDetail listens). */
export const OPEN_SAVE_DRAWING = 'rf:open-save-drawing';

export function explainNeedsAccount(): void {
  // Her own sheet is not the example: what it needs is to be saved (ux-rond 13 nov, "Exemplet går inte att ändra" on her own kitchen).
  if (isOwnSheet()) {
    toast.info(i18n.t('needsAccount.ownTitle', 'Spara ritningen först') as string, {
      id: 'needs-account',
      description: i18n.t('needsAccount.ownBody', 'Då blir den ett eget projekt, och det här går att göra.') as string,
      action: {
        label: i18n.t('demo.banner.saveDrawing', 'Spara min ritning') as string,
        onClick: () => window.dispatchEvent(new Event(OPEN_SAVE_DRAWING)),
      },
    });
    return;
  }
  toast.info(
    i18n.t('needsAccount.title', 'Exemplet går inte att ändra') as string,
    {
      id: 'needs-account',
      description: i18n.t('needsAccount.body', 'Skapa ett kostnadsfritt konto och gör samma sak i ett eget projekt.') as string,
      action: {
        label: i18n.t('needsAccount.cta', 'Skapa konto') as string,
        onClick: () => window.location.assign('/auth?reason=account'),
      },
    }
  );
}
