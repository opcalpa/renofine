import { lazy, Suspense, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRenaidaStore } from '@/stores/renaidaStore';
import { kindOf } from '../import/sortAdded';
import { ResumePhotos } from './ResumePhotos';

const RoomPhotosFlow = lazy(() => import('./RoomPhotosFlow').then((m) => ({ default: m.RoomPhotosFlow })));

/**
 * Lägg in on the phone (canvas "Lägg in, telefon"): one button on the plan, for whoever may change the
 * drawing. Photographing the room you stand in comes first, it is what a phone does best; picking from
 * Bilder or Filer takes photos of rooms and hands receipts to Renaida. Drawings are imported on a computer.
 */
export function RoomPhotosEntry() {
  const { t } = useTranslation();
  const [sheet, setSheet] = useState(false);
  const [flow, setFlow] = useState<{ files?: File[] } | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => setSheet(true)}
        className="absolute bottom-36 left-1/2 z-20 flex h-11 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border bg-background px-4 text-sm font-medium"
        data-testid="room-photos-open"
      >
        <Plus className="h-4 w-4" />
        {t('addSheet.title', 'Lägg in')}
      </button>
      {sheet && (
        <>
          <div className="fixed inset-0 z-[90] bg-black/30" onClick={() => setSheet(false)} aria-hidden="true" />
          <div className="fixed inset-x-0 bottom-0 z-[91] flex flex-col gap-3 rounded-t-2xl bg-background px-5 pb-7 pt-3" data-testid="add-phone-sheet">
            <span className="mx-auto h-1.5 w-10 rounded-full bg-muted" />
            <h2 className="font-display text-3xl font-light tracking-tight">{t('addSheet.title', 'Lägg in')}</h2>
            <p className="text-sm text-muted-foreground">{t('addSheet.phoneWhat', 'Foton av ett rum blir golv, färg och möbler. Kvitton läser Renaida in i budgeten.')}</p>
            <ResumePhotos onOpen={() => setSheet(false)} />
            <Button className="h-12" onClick={() => { setSheet(false); setFlow({}); }} data-testid="add-phone-shoot">
              {t('addSheet.shoot', 'Fota rummet du står i')}
            </Button>
            <Button variant="outline" className="h-12" onClick={() => pick.current?.click()}>
              {t('addSheet.pickPhone', 'Välj från Bilder eller Filer')}
            </Button>
            <input
              ref={pick}
              type="file"
              multiple
              accept="image/*,application/pdf,.heic,.heif"
              className="hidden"
              data-testid="add-phone-file"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = '';
                if (!files.length) return;
                // On a phone a picture is a photo of a room; only a file named like a receipt goes to Renaida.
                const receipts = files.filter((f) => kindOf(f, true) === 'receipt' || /\.pdf$/i.test(f.name));
                const photos = files.filter((f) => !receipts.includes(f));
                setSheet(false);
                if (receipts.length) {
                  useRenaidaStore.getState().setPendingShareFiles(receipts);
                  useRenaidaStore.getState().setPanelOpen(true);
                }
                if (photos.length) setFlow({ files: photos });
              }}
            />
          </div>
        </>
      )}
      {flow && (
        <Suspense fallback={null}>
          <RoomPhotosFlow onClose={() => setFlow(null)} initialFiles={flow.files} />
        </Suspense>
      )}
    </>
  );
}
