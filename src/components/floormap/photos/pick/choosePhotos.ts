/**
 * Which photos of a home are worth reading (BACKLOG folder-picks-the-best-photos-2026-12-16): per room the ones that
 * show the most of it, from different places. Pure, so the eval measures the choice that ships.
 */
import type { PhotoShows } from '../../../../../supabase/functions/_shared/photoPick';

export interface PickCandidate {
  /** The plan room it was taken in, null when that could not be told. */
  room: string | null;
  shows: PhotoShows;
  /** How sharp it is beside the others, 0–1. */
  sharp: number;
  /** A fingerprint of the picture (photoLook.ts), null when it was not measured. */
  look: bigint | null;
}

/** Three photos see a room from its corners; a fourth has been read without adding a thing (Gotlandsgatan, 34 photos). */
export const PER_ROOM = 3;

const SHOWS: Record<PhotoShows, number> = { room: 3, part: 2, detail: 0.5, none: 0 };

/** How many of the 64 bits differ: 0 is the same picture. */
export function lookDistance(a: bigint, b: bigint): number {
  let x = a ^ b;
  let n = 0;
  while (x) {
    x &= x - 1n;
    n++;
  }
  return n;
}

/** The indexes to read, in the order of the plan's rooms, and how many photos each room had. */
export function choosePhotos(photos: PickCandidate[], roomNames: string[], perRoom = PER_ROOM): { chosen: number[]; byRoom: Map<string, number[]>; rest: number[] } {
  const byRoom = new Map<string, number[]>();
  photos.forEach((p, i) => {
    if (p.room && p.shows !== 'none') byRoom.set(p.room, [...(byRoom.get(p.room) ?? []), i]);
  });
  const chosen: number[] = [];
  for (const name of roomNames) {
    const left = [...(byRoom.get(name) ?? [])];
    const mine: number[] = [];
    while (mine.length < perRoom && left.length) {
      // Each next one for what it shows, and for how unlike the ones already taken it is.
      const worth = (i: number) => {
        const p = photos[i];
        const unlike = mine.reduce((d, j) => (p.look !== null && photos[j].look !== null ? Math.min(d, lookDistance(p.look, photos[j].look!)) : d), 64);
        return SHOWS[p.shows] + 0.5 * p.sharp + (mine.length ? Math.min(unlike, 32) / 32 : 0);
      };
      const best = left.reduce((a, b) => (worth(b) > worth(a) ? b : a));
      // A close-up adds a handle, not a room: only when the room has nothing better.
      if (mine.length && photos[best].shows === 'detail') break;
      mine.push(best);
      left.splice(left.indexOf(best), 1);
    }
    chosen.push(...mine);
  }
  const taken = new Set(chosen);
  return { chosen, byRoom, rest: photos.map((_, i) => i).filter((i) => !taken.has(i)) };
}
