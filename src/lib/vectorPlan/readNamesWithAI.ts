/**
 * The room names of a drawing whose text is line work, read by a vision model.
 *
 * Only on the user's yes in the import dialog: this is the one step of the
 * vector import that sends anything away. The page is rendered, sent to the
 * `read-plan-names` edge function, and each name comes back as a label in the
 * same page units as the text layer would have given, so the import names its
 * rooms exactly as it does for a drawing with text.
 */

import { supabase } from '@/integrations/supabase/client';
import { rasterizePdfPage } from '@/lib/pdfRaster';
import type { RoomLabel } from './labels.ts';

/** Sonnet placed every label of an A1 sheet on its words at this size (19 Oct). */
const LONG_SIDE = 2400;

interface PlanName {
  name: string;
  x: number;
  y: number;
}

const toBase64 = (bytes: Uint8Array) => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};

/** Pixel centres → the page's units (the lines' width and height), y down in both. */
export function namesToLabels(names: PlanName[], image: { width: number; height: number }, page: { width: number; height: number }): RoomLabel[] {
  const kx = page.width / image.width;
  const ky = page.height / image.height;
  return names.map((n) => ({ text: n.name, x: n.x * kx, y: n.y * ky }));
}

export async function readNamesWithAI(
  bytes: Uint8Array,
  name: string,
  pageNumber: number,
  page: { width: number; height: number },
): Promise<RoomLabel[]> {
  const raster = await rasterizePdfPage(new File([bytes.slice()], name, { type: 'application/pdf' }), pageNumber, { longSide: LONG_SIDE });
  if (!raster) throw new Error('The page could not be rendered');
  const bitmap = await createImageBitmap(raster.file);
  const image = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  const { data, error } = await supabase.functions.invoke('read-plan-names', {
    body: { image: toBase64(new Uint8Array(await raster.file.arrayBuffer())), ...image },
  });
  if (error) throw error;
  return namesToLabels((data?.names ?? []) as PlanName[], image, page);
}

/**
 * The room names on a picture (a broker's plan, a screenshot, a photo of a sketch), in the
 * picture's own pixels. Asked in the picture mode, which keeps a size written with a room
 * ("Sovrum 11 m²", "10'x12'"): a picture has no scale of its own, so that is where it comes from.
 */
export async function readNamesOnPicture(png: Blob, image: { width: number; height: number }): Promise<RoomLabel[]> {
  const { data, error } = await supabase.functions.invoke('read-plan-names', {
    body: { image: toBase64(new Uint8Array(await png.arrayBuffer())), ...image, kind: 'picture' },
  });
  if (error) throw error;
  return ((data?.names ?? []) as PlanName[]).map((n) => ({ text: n.name, x: n.x, y: n.y }));
}

/**
 * A picture's doors and windows as pixel boxes, asked beside its names (the hybrid on the held-out card):
 * our walls snap them in place. Null when the reading fails, so the picture keeps the pixel rules' openings.
 */
export async function readOpeningsOnPicture(
  png: Blob,
  image: { width: number; height: number },
): Promise<{ doors: [number, number, number, number][]; windows: [number, number, number, number][] } | null> {
  try {
    const { data, error } = await supabase.functions.invoke('read-plan-names', {
      body: { image: toBase64(new Uint8Array(await png.arrayBuffer())), ...image, kind: 'openings' },
    });
    if (error || !data?.openings) return null;
    return { doors: data.openings.doors ?? [], windows: data.openings.windows ?? [] };
  } catch {
    return null;
  }
}

/**
 * What each drawn thing on a picture IS, one word per cut-out (supabase/functions/_shared/planThings.ts), in the
 * order sent. Null when the reading fails, so the import keeps the rules' guess from the size.
 */
export async function readThingsOnPicture(crops: string[]): Promise<(string | null)[] | null> {
  try {
    const { data, error } = await supabase.functions.invoke('read-plan-names', { body: { kind: 'things', crops } });
    if (error || !Array.isArray(data?.things)) return null;
    return (data.things as unknown[]).map((w) => (typeof w === 'string' ? w : null));
  } catch {
    return null;
  }
}
