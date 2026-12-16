import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { useInspirationActions } from '@/components/project/overview/inspiration/hooks/useInspirationActions';
import { PhotoZoom } from './PhotoZoom';
import { ROOM_PHOTO_KINDS, type RoomPhotoKind, usePhotoWindow, useRoomPhotos } from './roomPhotos';

const SHOWN = 6;

/**
 * Foton, last in the room's panel (Carl 16 dec: "relaterade bilder ... längst ned i denna höger drawer"): the room's
 * photos of one kind. A click lays the photo over the drawing in a window of its own, so the drawing can be edited
 * beside it; on a phone it opens full screen.
 */
export function RoomPhotoStrip({ projectId, roomId, canAdd }: { projectId: string; roomId: string; canAdd: boolean }) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const byKind = useRoomPhotos(projectId, roomId);
  const [chosen, setChosen] = useState<RoomPhotoKind | null>(null);
  const [all, setAll] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { handleUpload, uploading } = useInspirationActions(projectId, 'gallery', 'before', 'all', [], () => {});

  const kinds = ROOM_PHOTO_KINDS.filter((k) => byKind[k].length > 0);
  const kind = chosen && byKind[chosen].length ? chosen : kinds[0] ?? 'before';
  const photos = byKind[kind];
  const total = ROOM_PHOTO_KINDS.reduce((n, k) => n + byKind[k].length, 0);
  const shown = all ? photos : photos.slice(0, SHOWN);

  const open = (i: number) => {
    if (isMobile) setZoom(i);
    else usePhotoWindow.getState().show({ projectId, roomId, kind, photoId: photos[i].id });
  };

  return (
    <section className="border-t" data-testid="room-photos-strip">
      <div className="flex items-center px-4 pb-1 pt-3.5">
        <h4 className="flex-1 text-[11px] text-gray-400">
          {total ? t('photos.strip.titleCount', 'Foton · {{count}}', { count: total }) : t('photos.strip.title', 'Foton')}
        </h4>
        {canAdd && (
          <>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1 text-[11px] text-gray-500 hover:text-gray-900 disabled:opacity-50"
              data-testid="room-photos-strip-add"
            >
              <Plus className="h-3 w-3" />
              {t('photos.strip.add', 'Lägg till')}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void handleUpload(e.target.files, { kind, roomId });
                e.target.value = '';
              }}
            />
          </>
        )}
      </div>
      {total === 0 ? (
        <p className="px-4 pb-3 text-xs text-gray-500" data-testid="room-photos-strip-empty">
          {t('photos.strip.empty', 'Inga foton av rummet än.')}
        </p>
      ) : (
        <div className="px-4 pb-3">
          {kinds.length > 1 && (
            <div className="mb-2 flex gap-3 text-xs" role="tablist">
              {kinds.map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={k === kind}
                  onClick={() => { setChosen(k); setAll(false); }}
                  className={k === kind ? 'text-gray-900 underline decoration-gray-400 underline-offset-4' : 'text-gray-500 hover:text-gray-900'}
                  data-testid={`room-photos-strip-kind-${k}`}
                >
                  {t(`overview.home.kind.${k}`)} <span className="text-gray-400">{byKind[k].length}</span>
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-3 gap-1">
            {shown.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => open(i)}
                aria-label={t('photos.zoom.open', 'Klicka för att se fotot större')}
                className="aspect-square overflow-hidden rounded-sm bg-gray-100 outline-none ring-primary focus-visible:ring-2"
                data-testid="room-photos-strip-thumb"
              >
                <img src={p.url} alt={p.caption ?? ''} loading="lazy" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
          {photos.length > SHOWN && (
            <button type="button" onClick={() => setAll((a) => !a)} className="mt-1.5 text-xs text-gray-500 hover:text-gray-900" data-testid="room-photos-strip-all">
              {all ? t('photos.strip.fewer', 'Färre') : t('photos.strip.all', 'Alla {{count}}', { count: photos.length })}
            </button>
          )}
        </div>
      )}
      {isMobile && (
        <PhotoZoom
          srcs={photos.map((p) => p.url)}
          captions={photos.map((p) => p.caption ?? undefined)}
          index={zoom}
          onIndex={setZoom}
          onClose={() => setZoom(null)}
        />
      )}
    </section>
  );
}
