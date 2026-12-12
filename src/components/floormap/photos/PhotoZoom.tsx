import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

/**
 * A photo of the import at full size, to check what a small thumbnail shows (Carl 12 dec: "klicka för att förstora
 * preview på bilderna"). Arrows and ← → step through the others in the same list; Esc closes.
 */
export function PhotoZoom({ srcs, index, captions, onIndex, onClose }: { srcs: string[]; index: number | null; captions?: (string | undefined)[]; onIndex: (i: number) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const open = index !== null && !!srcs[index];
  const step = (d: number) => index !== null && srcs.length > 1 && onIndex((index + d + srcs.length) % srcs.length);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  if (!open || index === null) return null;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      {/* Over the photo flow, which sits at z-[100] over the planner. */}
      <DialogContent size="5xl" className="z-[120] md:p-4" overlayClassName="z-[110]" data-testid="photo-zoom">
        <DialogTitle className="text-sm font-medium">{t('photos.zoom.of', 'Foto {{n}} av {{count}}', { n: index + 1, count: srcs.length })}</DialogTitle>
        <DialogDescription className={captions?.[index] ? 'text-sm' : 'sr-only'}>{captions?.[index] ?? t('photos.zoom.hint', 'Pilarna bläddrar till nästa foto')}</DialogDescription>
        <div className="relative flex items-center justify-center">
          <img src={srcs[index]} alt="" className="max-h-[75vh] max-w-full rounded-md object-contain" />
          {srcs.length > 1 && (
            <>
              <button type="button" onClick={() => step(-1)} aria-label={t('photos.zoom.prev', 'Föregående foto')} className="absolute left-1 rounded-full bg-background/80 p-2 hover:bg-background">
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button type="button" onClick={() => step(1)} aria-label={t('photos.zoom.next', 'Nästa foto')} className="absolute right-1 rounded-full bg-background/80 p-2 hover:bg-background">
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
