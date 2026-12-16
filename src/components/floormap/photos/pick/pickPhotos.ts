/**
 * A folder of photos down to the ones worth reading (BACKLOG folder-picks-the-best-photos-2026-12-16). On the
 * computer: what cannot be opened, what is too small, the same picture twice. Then one look at small copies, thirty
 * at a time, for which room each is of (pick-room-photos). Then the choice, per room (choosePhotos).
 */
import { supabase } from '@/integrations/supabase/client';
import type { PlanRoomForPhotos } from '../../../../../supabase/functions/_shared/roomPhotos';
import { AccountNeeded, refusedForAccount } from '../accountNeeded';
import { PICK_BATCH, type PhotoPick, type PhotoShows } from '../../../../../supabase/functions/_shared/photoPick';
import { folderOf } from '../../import/addedFiles';
import { choosePhotos, lookDistance } from './choosePhotos';
import { measurePhoto, type PhotoMeasure } from './photoLook';

/** Up to this many are read as they are: choosing among a handful saves nobody anything. */
export const READ_ALL_UP_TO = 12;
/** The most one look takes: three hundred small copies are ten questions. */
const MOST = 300;
/** Without the look by room (no connection, the hour's limit): no more than this is read. */
const WITHOUT_ROOMS = 40;
const SMALLEST_SIDE = 400;
/** Bits of 64 that may differ between two copies of the same view (a burst, a resaved picture). */
const SAME = 5;

export type LeftOutWhy = 'same' | 'small' | 'unopenable' | null;

export interface PickedPhoto {
  file: File;
  small: string | null;
  room: string | null;
  shows: PhotoShows;
  why: LeftOutWhy;
}

export interface PickResult {
  photos: PickedPhoto[];
  chosen: number[];
  /** False: the rooms could not be told, the sharpest were taken instead. */
  byRoom: boolean;
}

/** The same view twice: the sharper stays. Returns the indexes that go. Pure. */
export function sameViews(photos: { look: bigint; sharpness: number }[]): Set<number> {
  const out = new Set<number>();
  for (let i = 0; i < photos.length; i++) {
    if (out.has(i)) continue;
    for (let j = i + 1; j < photos.length; j++) {
      if (out.has(j) || lookDistance(photos[i].look, photos[j].look) > SAME) continue;
      if (photos[j].sharpness > photos[i].sharpness) {
        out.add(i);
        break;
      }
      out.add(j);
    }
  }
  return out;
}

/** Evenly through the list when there are more than one look takes: a folder is in the order the home was walked. */
export const evenly = (idx: number[], most: number): number[] =>
  idx.length <= most ? idx : Array.from({ length: most }, (_, k) => idx[Math.floor((k * idx.length) / most)]);

const signature = (files: File[]) => files.map((f) => `${f.name}|${f.size}|${f.lastModified}`).join('\n');
/** How many of the photos that got no answer are read anyway. */
const UNSEEN_MOST = 10;
/** The last look, kept while the page is open: closed too early and opened again is not a second look. */
let last: { key: string; result: PickResult } | null = null;

export async function pickPhotos(
  files: File[],
  rooms: PlanRoomForPhotos[],
  onProgress: (done: number, of: number) => void,
  only?: string,
): Promise<PickResult> {
  const key = `${only ?? ''}\n${rooms.map((r) => r.name).join('|')}\n${signature(files)}`;
  if (last?.key === key) return last.result;

  const measured: (PhotoMeasure | null)[] = new Array(files.length).fill(null);
  let next = 0;
  let done = 0;
  onProgress(0, files.length);
  await Promise.all(
    Array.from({ length: Math.min(3, files.length) }, async () => {
      while (next < files.length) {
        const i = next++;
        measured[i] = await measurePhoto(files[i]);
        onProgress(++done, files.length);
      }
    }),
  );

  const photos: PickedPhoto[] = files.map((file, i) => {
    const m = measured[i];
    return { file: m?.file ?? file, small: m?.small ?? null, room: null, shows: 'part', why: !m ? 'unopenable' : m.long < SMALLEST_SIDE ? 'small' : null };
  });
  const open = photos.flatMap((p, i) => (p.why ? [] : [i]));
  for (const k of sameViews(open.map((i) => measured[i]!))) photos[open[k]].why = 'same';
  const asked = evenly(open.filter((i) => !photos[i].why), MOST);

  const batches: number[][] = [];
  for (let i = 0; i < asked.length; i += PICK_BATCH) batches.push(asked.slice(i, i + PICK_BATCH));
  const look = async (batch: number[], again = false): Promise<PhotoPick[] | null> => {
      const { data, error } = await supabase.functions.invoke<{ picks?: PhotoPick[] }>('pick-room-photos', {
        body: { rooms, photos: batch.map((i) => ({ image: photos[i].small!.split(',')[1], folder: folderOf(files[i]), name: files[i].name })) },
      });
      if (error || data?.picks?.length !== batch.length) {
        if (await refusedForAccount(error)) throw new AccountNeeded();
        if (!again) return look(batch, true);
        console.error('Sorting the photos by room failed:', error);
        return null;
      }
      return data.picks;
  };
  const answers = await Promise.all(batches.map((batch) => look(batch)));

  const sharpest = Math.max(1, ...asked.map((i) => measured[i]!.sharpness));
  const byRoom = answers.some(Boolean);
  batches.forEach((batch, b) =>
    batch.forEach((i, k) => {
      const pick = answers[b]?.[k];
      if (!pick) return;
      photos[i].shows = pick.shows;
      // Let go on one room: every photo that shows a room is of that room.
      photos[i].room = only ? (pick.shows === 'none' ? null : only) : pick.room === 'okänt' ? null : pick.room;
    }),
  );

  const sharp = (i: number) => Math.sqrt(measured[i]!.sharpness / sharpest);
  const chosen = byRoom
    ? choosePhotos(asked.map((i) => ({ room: photos[i].room, shows: photos[i].shows, sharp: sharp(i), look: measured[i]!.look })), only ? [only] : rooms.map((r) => r.name), only ? 6 : undefined).chosen.map((k) => asked[k])
    : [...asked].sort((a, b) => measured[b]!.sharpness - measured[a]!.sharpness).slice(0, WITHOUT_ROOMS).sort((a, b) => a - b);
  // Photos no answer came for are not facades: the sharpest of them are read too, or a whole kitchen could go missing.
  const unseen = byRoom ? batches.flatMap((batch, b) => (answers[b] ? [] : batch)) : [];
  chosen.push(...[...unseen].sort((a, b) => measured[b]!.sharpness - measured[a]!.sharpness).slice(0, UNSEEN_MOST));
  const result = { photos, chosen: chosen.sort((a, b) => a - b), byRoom };
  // A look that failed, whole or in part, is tried again next time.
  if (answers.every(Boolean)) last = { key, result };
  return result;
}
