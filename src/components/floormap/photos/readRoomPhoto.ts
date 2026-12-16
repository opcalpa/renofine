/**
 * One phone photo to read-room-photos: shrunk to 1568 px on its long side (what the model sees anyway,
 * and what the eval measured), as JPEG, with what the plan holds per room. The file's name goes along for the
 * logs and for a saved run to answer the same photo again (e2e planner-listing-link); the function ignores it.
 */
import { supabase } from '@/integrations/supabase/client';
import { heicToJpeg, isHeicFile } from '@/lib/heic';
import type { PlanRoomForPhotos, RoomPhotoAnswer } from '../../../../supabase/functions/_shared/roomPhotos';
import { rememberReading, rememberedReading } from './photoSession';
import { inPlanNames } from './photoProposal';
import { AccountNeeded, refusedForAccount } from './accountNeeded';

const LONG_SIDE = 1568;
/** A photo takes some ten seconds; one that has said nothing for this long is left out, so the count never stands still. */
const GIVE_UP_MS = 90_000;

const withinTime = <T,>(work: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, no) => (timer = setTimeout(() => no(new Error('no answer in time')), GIVE_UP_MS)));
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
};

async function toJpegBase64(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
}

export async function readRoomPhoto(file: File, rooms: PlanRoomForPhotos[]): Promise<RoomPhotoAnswer> {
  const image = await toJpegBase64(file);
  const { data, error } = await supabase.functions.invoke('read-room-photos', { body: { image, rooms, name: file.name } });
  if (error || !data?.answer) throw error ?? new Error('no answer');
  return inPlanNames(data.answer as RoomPhotoAnswer, rooms.map((r) => r.name));
}

/** Every photo read, four at a time; a photo that fails is left out, not the room. Throws AccountNeeded for a visitor. */
export async function readRoomPhotos(
  files: File[],
  rooms: PlanRoomForPhotos[],
  onProgress: (done: number) => void,
  onRead?: (pair: { file: File; answer: RoomPhotoAnswer }) => void,
): Promise<{ answers: RoomPhotoAnswer[]; pairs: { file: File; answer: RoomPhotoAnswer }[]; failed: number; unopenable: number; limited: number }> {
  const answers: RoomPhotoAnswer[] = [];
  const pairs: { file: File; answer: RoomPhotoAnswer }[] = [];
  let failed = 0;
  let unopenable = 0;
  // Refused for the hour's limit (read-room-photos, 80 photos an hour): waiting helps, and the owner should know how long.
  let limited = 0;
  let done = 0;
  const queue = [...files];
  await Promise.all(
    Array.from({ length: Math.min(4, files.length) }, async () => {
      while (queue.length) {
        const original = queue.shift()!;
        // Read before while the page has been open: the same answer, no second reading.
        const known = rememberedReading(original);
        if (known) {
          // Remembered against the plan as it was: its names follow the plan as it is now.
          const now = { ...known, answer: inPlanNames(known.answer, rooms.map((r) => r.name)) };
          answers.push(now.answer);
          pairs.push(now);
          onRead?.(now);
          onProgress(++done);
          continue;
        }
        try {
          // An iPhone saves HEIC, which Chrome cannot draw: made a JPEG first, and that JPEG is what the steps show.
          const { f, answer } = await withinTime(
            (async () => {
              const f = isHeicFile(original) ? await heicToJpeg(original) : original;
              return { f, answer: await readRoomPhoto(f, rooms) };
            })(),
          );
          answers.push(answer);
          pairs.push({ file: f, answer });
          onRead?.({ file: f, answer });
          rememberReading(original, f, answer);
        } catch (e) {
          if (await refusedForAccount(e)) {
            queue.length = 0;
            throw new AccountNeeded();
          }
          console.error('Reading a room photo failed:', e);
          failed++;
          // The picture itself could not be opened (a format the browser cannot draw): waiting will not help.
          if (e instanceof DOMException && (e.name === 'InvalidStateError' || e.name === 'EncodingError')) unopenable++;
          else if ((e as { context?: { status?: number } } | null)?.context?.status === 429) limited++;
        }
        onProgress(++done);
      }
    }),
  );
  return { answers, pairs, failed, unopenable, limited };
}
