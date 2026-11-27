/**
 * What the photos gave survives the card closing (Carl 26 nov: one tap back too early lost the reading).
 * Every photo read is remembered while the page is open, so the same photos handed over again are not
 * read a second time; and the rooms not yet gone through wait as "Fortsätt där du var".
 */
import { create } from 'zustand';
import type { RoomPhotoAnswer } from '../../../../supabase/functions/_shared/roomPhotos';

const signature = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;

/** A photo read once: the JPEG the steps show and what it said. Keyed by the original and by the JPEG. */
const read = new Map<string, { file: File; answer: RoomPhotoAnswer }>();

export function rememberedReading(file: File): { file: File; answer: RoomPhotoAnswer } | undefined {
  return read.get(signature(file));
}

export function rememberReading(original: File, file: File, answer: RoomPhotoAnswer): void {
  const entry = { file, answer };
  read.set(signature(original), entry);
  read.set(signature(file), entry);
}

interface Waiting {
  /** The photos of the rooms not yet gone through, room by room. */
  groups: File[][];
  /** Opened from a room's panel or dropped on a room. */
  room?: string;
}

interface PhotoSessionState {
  waiting: Waiting | null;
  setWaiting: (waiting: Waiting | null) => void;
  /** A room gone through: its photos no longer wait. */
  roomDone: (files: File[]) => void;
}

export const usePhotoSession = create<PhotoSessionState>((set, get) => ({
  waiting: null,
  setWaiting: (waiting) => set({ waiting: waiting && waiting.groups.length ? waiting : null }),
  roomDone: (files) => {
    const w = get().waiting;
    if (!w) return;
    const groups = w.groups.filter((g) => !g.some((f) => files.includes(f)));
    set({ waiting: groups.length ? { ...w, groups } : null });
  },
}));

/** The rooms still waiting, and their photos in one list to hand over again. */
export function waitingPhotos(): { rooms: number; files: File[]; room?: string } | null {
  const w = usePhotoSession.getState().waiting;
  return w ? { rooms: w.groups.length, files: w.groups.flat(), room: w.room } : null;
}

/**
 * What the rows being confirmed look like, for the plan (Carl 27 nov: wall tiles and paint only show in the wall
 * view and 3D, so a ticked wall row changed nothing he could see). Shown while the rows are confirmed, gone at Klart.
 */
export interface PhotoLook {
  roomId: string;
  walls: string | null;
}

export const usePhotoLook = create<{ look: PhotoLook | null; setLook: (look: PhotoLook | null) => void }>((set) => ({
  look: null,
  setLook: (look) => set({ look }),
}));
