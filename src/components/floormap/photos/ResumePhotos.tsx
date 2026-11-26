import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { useAddStore } from '../import/addStore';
import { usePhotoSession, waitingPhotos } from './photoSession';

/**
 * "Fortsätt där du var": rooms whose photos are read but not yet gone through, one tap away in Lägg in.
 * Nothing when nothing waits.
 */
export function ResumePhotos({ onOpen }: { onOpen?: () => void }) {
  const { t } = useTranslation();
  const waiting = usePhotoSession((s) => s.waiting);
  if (!waiting) return null;
  const rooms = waiting.groups.length;
  return (
    <button
      type="button"
      className="flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left hover:bg-muted"
      onClick={() => {
        const w = waitingPhotos();
        if (!w) return;
        onOpen?.();
        useAddStore.getState().openPhotos(w.files, w.room);
      }}
      data-testid="room-photos-resume"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium">{t('photos.resume', 'Fortsätt där du var')}</span>
        <span className="text-xs text-muted-foreground">
          {t('photos.waitingShort', { count: rooms, defaultValue_one: '1 rum med lästa foton', defaultValue_other: '{{count}} rum med lästa foton' })}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </button>
  );
}
