/**
 * The moodboard beside the drawings (BACKLOG photos-kept-as-before-2026-12-15, canvas MoodboardStor; Carl 15 dec):
 * "Moodboard" in the planner's list of plans opens the project's inspiration pictures large. It is the same board as
 * Inspiration under "Alla bilder" on Översikt, not a drawing: the pictures, their size and order live on the photos.
 */
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { InspirationSection } from '@/components/project/overview/InspirationSection';
import { PopupLayer } from '@/components/project/overview/inspiration/popupLayer';

/** The board sits above the planner's bar (z-60); its own menus and dialogs sit above the board. */
const ABOVE_BOARD = { content: 'z-[90]', overlay: 'z-[85]' };

export function MoodboardDialog({ projectId, open, onClose }: { projectId: string; open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="7xl" className="z-[80] md:max-h-[92vh] md:p-5" overlayClassName="z-[75]" data-testid="moodboard-dialog">
        <DialogTitle>{t('moodboard.title', 'Moodboard')}</DialogTitle>
        <DialogDescription>{t('moodboard.description', 'Projektets inspirationsbilder, samma som under Inspiration på Översikt. Välj ett rum för bara dess bilder.')}</DialogDescription>
        {open && (
          <PopupLayer.Provider value={ABOVE_BOARD}>
            <InspirationSection projectId={projectId} currency="SEK" filter="inspiration" embedded />
          </PopupLayer.Provider>
        )}
      </DialogContent>
    </Dialog>
  );
}
