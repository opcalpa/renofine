import { useMemo } from 'react';
import { create } from 'zustand';
import { useInspirationData } from '@/components/project/overview/inspiration/hooks/useInspirationData';
import type { InspoPhoto } from '@/components/project/overview/inspiration/types';

/** The kinds a room's photos come in, in the order the panel offers them. */
export const ROOM_PHOTO_KINDS = ['before', 'inspiration', 'during', 'after'] as const;
export type RoomPhotoKind = (typeof ROOM_PHOTO_KINDS)[number];

/**
 * A room's photos per kind, read from the same query as Översikt's band, so a photo added in one
 * place shows in the other without a second read.
 */
export function useRoomPhotos(projectId: string, roomId: string): Record<RoomPhotoKind, InspoPhoto[]> {
  const { beforePhotos, duringPhotos, afterPhotos, allPhotos } = useInspirationData(projectId, 'all');
  return useMemo(() => {
    const of = (list: InspoPhoto[]) => list.filter((p) => p.roomId === roomId);
    return { before: of(beforePhotos), inspiration: of(allPhotos), during: of(duringPhotos), after: of(afterPhotos) };
  }, [beforePhotos, duringPhotos, afterPhotos, allPhotos, roomId]);
}

export interface PhotoWindowTarget {
  projectId: string;
  roomId: string;
  kind: RoomPhotoKind;
  photoId: string;
}

interface PhotoWindowState {
  /** The photo shown over the drawing; it stays when another room is clicked, until its × is pressed. */
  open: PhotoWindowTarget | null;
  show: (target: PhotoWindowTarget) => void;
  setPhoto: (photoId: string) => void;
  close: () => void;
}

export const usePhotoWindow = create<PhotoWindowState>((set) => ({
  open: null,
  show: (target) => set({ open: target }),
  setPhoto: (photoId) => set((s) => (s.open ? { open: { ...s.open, photoId } } : s)),
  close: () => set({ open: null }),
}));
