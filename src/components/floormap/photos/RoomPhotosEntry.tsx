import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera } from 'lucide-react';

const RoomPhotosFlow = lazy(() => import('./RoomPhotosFlow').then((m) => ({ default: m.RoomPhotosFlow })));

/** The phone's way into Foton fyller rummet: one button on the plan, for whoever may change the drawing. */
export function RoomPhotosEntry() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="absolute bottom-36 left-1/2 z-20 flex h-11 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border bg-background px-4 text-sm font-medium"
        data-testid="room-photos-open"
      >
        <Camera className="h-4 w-4" />
        {t('photos.open', 'Fota rummen så fylls de i')}
      </button>
      {open && (
        <Suspense fallback={null}>
          <RoomPhotosFlow onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
