import { useTranslation } from 'react-i18next';
import { Image } from 'lucide-react';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { ROOM_PHOTO_KINDS, usePhotoWindow, useRoomPhotos } from './roomPhotos';

/**
 * "Foton" in a selected room's row, in plan and 3D alike (blind review 16 dec: the photos at the bottom of the room's
 * panel took two minutes to find, and 3D had no way to them). Opens the room's first photo over the drawing; shown
 * only when the room has photos.
 */
export function RoomPhotosAction({ room }: { room: FloorMapShape }) {
  const projectId = useFloorMapStore((s) => s.currentProjectId);
  if (!projectId || !room.roomId) return null;
  return <PhotosButton projectId={projectId} roomId={room.roomId} />;
}

function PhotosButton({ projectId, roomId }: { projectId: string; roomId: string }) {
  const { t } = useTranslation();
  const byKind = useRoomPhotos(projectId, roomId);
  const kind = ROOM_PHOTO_KINDS.find((k) => byKind[k].length > 0);
  if (!kind) return null;
  const count = ROOM_PHOTO_KINDS.reduce((n, k) => n + byKind[k].length, 0);
  return (
    <button
      type="button"
      onClick={() => usePhotoWindow.getState().show({ projectId, roomId, kind, photoId: byKind[kind][0].id })}
      className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
      title={t('photos.action.title', 'Lägger rummets foto bredvid ritningen')}
      data-testid="room-photos-open"
    >
      <Image className="h-3.5 w-3.5" />
      {t('photos.action.button', 'Foton')}
      <span className="text-gray-400">{count}</span>
    </button>
  );
}
