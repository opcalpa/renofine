import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, MousePointer2 } from 'lucide-react';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { objectsInRoom, photoReminders, setPhotoReminders } from './applyPhotoProposal';

const RoomPhotosFlow = lazy(() => import('./RoomPhotosFlow').then((m) => ({ default: m.RoomPhotosFlow })));

/**
 * The room panel's line for Foton fyller rummet on the desktop: fill this room from photos, and find the
 * furniture the photos put in the middle of it, waiting to be moved into place.
 */
export function RoomPhotosSection({ room }: { room: FloorMapShape }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // Re-read on every shape change: an object moved out of the room stops counting.
  useFloorMapStore((s) => s.shapes);
  const fromPhotos = objectsInRoom(room).filter((s) => (s.metadata as { source?: string } | undefined)?.source === 'room-photos');
  const name = room.name?.trim();
  const reminders = photoReminders(room);
  const what = (k: string) => (k === 'glass_partition' ? t('photos.glass', 'glasparti') : t('photos.balconyDoor', 'balkongdörr'));
  return (
    <div className="flex flex-col gap-1 border-b px-4 py-2.5 text-xs" data-testid="room-photos-section">
      {fromPhotos.length > 0 && (
        <button
          type="button"
          className="flex items-center gap-2 text-left text-gray-700 hover:text-gray-900"
          onClick={() => useFloorMapStore.getState().setSelectedShapeIds(fromPhotos.map((s) => s.id))}
          data-testid="room-photos-select"
        >
          <MousePointer2 className="h-3.5 w-3.5 shrink-0" />
          {t('photos.waitingFurniture', '{{count}} möbler från fotona står mitt i rummet (klicka = markera dem och dra dem på plats)', { count: fromPhotos.length })}
        </button>
      )}
      {reminders.map((r, i) => (
        <div key={`${r.kind}:${r.toRoom}`} className="flex items-start gap-2 text-gray-700" data-testid="room-photos-reminder">
          <span className="flex-1">
            {t('photos.reminders', 'Från fotona, att rita in: {{list}}', {
              list: [what(r.kind), r.toRoom ? t('photos.towards', 'Mot {{room}}', { room: r.toRoom }).toLowerCase() : null, r.where].filter(Boolean).join(', '),
            })}
          </span>
          <button type="button" className="shrink-0 text-gray-500 underline hover:text-gray-900" onClick={() => setPhotoReminders(room, reminders.filter((_, j) => j !== i))}>
            {t('photos.reminderDone', 'Ritat (klicka = ta bort påminnelsen)')}
          </button>
        </div>
      ))}
      {name && (
        <button type="button" className="flex items-center gap-2 text-left text-primary hover:underline" onClick={() => setOpen(true)} data-testid="room-photos-desktop-open">
          <Camera className="h-3.5 w-3.5 shrink-0" />
          {t('photos.fillThisRoom', 'Fyll rummet med foton: golv, väggar, tak och möbler')}
        </button>
      )}
      {open && name && (
        <Suspense fallback={null}>
          <RoomPhotosFlow onClose={() => setOpen(false)} presetRoom={name} />
        </Suspense>
      )}
    </div>
  );
}
