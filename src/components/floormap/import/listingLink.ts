/**
 * Lägg in from a link (BACKLOG listing-link-to-plan-2026-12-11): the listing's pictures are fetched through
 * read-listing (broker sites send no CORS headers), the floor plan is told from the photos by its pixels, and
 * the files are handed to the same sheet as dropped files. The living area rides on the drawing's file name,
 * which the picture import already reads for its scale ("Gotlandsgatan 71 64 m².png").
 */
import { supabase } from '@/integrations/supabase/client';
import { linkIn } from '../../../../supabase/functions/_shared/listing';
import { TONE_SIDE, looksLikePlan, pictureTone } from './planPicture';

export { linkIn };
import { isRoomName } from '@/lib/rasterPlan/picturePlan';
import { sortAdded, type AddedFile } from './sortAdded';
import { markFromListing } from '../photos/keepRoomPhotos';

export type ListingRefusal = 'bad_url' | 'refused' | 'empty' | 'signin' | 'busy' | 'failed';

export class ListingError extends Error {
  constructor(public readonly why: ListingRefusal) {
    super(why);
  }
}

export interface ListingRead {
  sorted: AddedFile[];
  title: string | null;
  areaM2: number | null;
  ceilingMm: number | null;
  drawings: number;
  photos: number;
}

interface ListingAnswer {
  error?: string;
  direct?: boolean;
  title: string | null;
  areaM2: number | null;
  rooms: number | null;
  ceilingMm: number | null;
  images: { url: string; sig: string }[];
}

/** A picture too small to be the home's (a thumbnail, a logo): not read. */
const SMALLEST_SIDE = 500;
const TOGETHER = 4;

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();

async function toneOf(blob: Blob): Promise<{ plan: boolean; long: number } | null> {
  try {
    const bitmap = await createImageBitmap(blob);
    const long = Math.max(bitmap.width, bitmap.height);
    const scale = Math.min(1, TONE_SIDE / long);
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    return { plan: looksLikePlan(pictureTone(ctx.getImageData(0, 0, w, h).data)), long };
  } catch {
    return null;
  }
}

/** The bytes come untyped (see read-listing): what the file is, from how it begins. Null for anything else. */
async function typed(blob: Blob): Promise<Blob | null> {
  const b = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const starts = (...sig: number[]) => sig.every((v, i) => b[i] === v);
  const type = starts(0x89, 0x50, 0x4e, 0x47)
    ? 'image/png'
    : starts(0xff, 0xd8, 0xff)
      ? 'image/jpeg'
      : starts(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
        ? 'image/webp'
        : starts(0x25, 0x50, 0x44, 0x46)
          ? 'application/pdf'
          : null;
  return type ? new Blob([blob], { type }) : null;
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/webp': 'webp', 'image/jpeg': 'jpg', 'application/pdf': 'pdf' };

export async function readListingLink(url: string, onProgress?: (done: number, of: number) => void): Promise<ListingRead> {
  const { data, error } = await supabase.functions.invoke<ListingAnswer>('read-listing', { body: { url } });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    throw new ListingError(status === 401 ? 'signin' : status === 429 ? 'busy' : status === 400 ? 'bad_url' : 'failed');
  }
  if (!data || data.error) throw new ListingError(data?.error === 'bad_url' ? 'bad_url' : 'refused');
  if (!data.images.length) throw new ListingError('empty');

  const blobs: (Blob | null)[] = new Array(data.images.length).fill(null);
  let next = 0;
  let done = 0;
  onProgress?.(0, blobs.length);
  await Promise.all(
    Array.from({ length: Math.min(TOGETHER, blobs.length) }, async () => {
      while (next < blobs.length) {
        const i = next++;
        const { url: image, sig } = data.images[i];
        const got = await supabase.functions.invoke('read-listing', { body: { image, sig } });
        if (!got.error && got.data instanceof Blob) blobs[i] = await typed(got.data);
        onProgress?.(++done, blobs.length);
      }
    }),
  );

  const title = data.title ? safeName(data.title) : null;
  if (data.direct) {
    const blob = blobs[0];
    if (!blob) throw new ListingError('refused');
    const last = decodeURIComponent(new URL(data.images[0].url).pathname.split('/').pop() || 'ritning');
    const name = /\.\w{3,4}$/.test(last) ? last : `${last}.${EXT[blob.type] ?? 'png'}`;
    const { sorted } = await sortAdded([new File([blob], safeName(name), { type: blob.type })]);
    if (!sorted.length) throw new ListingError('empty');
    return { sorted, title: null, areaM2: null, ceilingMm: null, drawings: sorted.filter((f) => f.kind === 'drawing').length, photos: 0 };
  }

  const plans: File[] = [];
  const photos: File[] = [];
  const area = data.areaM2 ? ` ${String(data.areaM2).replace('.', ',')} m²` : '';
  for (const blob of blobs) {
    if (!blob) continue;
    if (blob.type === 'application/pdf') {
      plans.push(new File([blob], `${title ?? 'Ritning'}${area}${plans.length ? ` ${plans.length + 1}` : ''}.pdf`, { type: blob.type }));
      continue;
    }
    const tone = await toneOf(blob);
    if (!tone || tone.long < SMALLEST_SIDE) continue;
    const ext = EXT[blob.type] ?? 'jpg';
    // The area is read off the name as the home's, unless the words before it name a room: then it goes first.
    const planName = title && isRoomName(title) ? `${area.trim()} ${title}` : `${title ?? 'Planritning'}${area}`;
    if (tone.plan) plans.push(new File([blob], `${planName}${plans.length ? ` ${plans.length + 1}` : ''}.${ext}`, { type: blob.type }));
    else {
      const photo = new File([blob], `${title ?? 'Annons'} foto ${photos.length + 1}.${ext}`, { type: blob.type });
      // Kept on its room as Före later, with the listing's address (photos-kept-as-before-2026-12-15).
      markFromListing(photo, url);
      photos.push(photo);
    }
  }
  if (!plans.length && !photos.length) throw new ListingError('empty');
  return {
    sorted: [...plans.map((file) => ({ file, kind: 'drawing' as const })), ...photos.map((file) => ({ file, kind: 'photos' as const }))],
    title,
    areaM2: data.areaM2,
    ceilingMm: data.ceilingMm,
    drawings: plans.length,
    photos: photos.length,
  };
}
