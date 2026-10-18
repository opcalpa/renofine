/**
 * Put a drawing under the canvas as a trace-over layer.
 *
 * Three ways in, one shape out:
 *   - upload a NEW image                 → uploadPlanImage
 *   - upload a NEW pdf                   → uploadPlanImage (page rasterized)
 *   - reuse a file ALREADY in the project → planLayerFromStoredFile
 *
 * The canvas only ever renders an image, so a PDF is rasterized to a PNG and
 * that PNG is what the layer points at. The original stays where it is — the
 * layer is a derivative, not a replacement.
 *
 * Shared by the v2 EditorToolbar (and eventually the legacy toolbar, which
 * currently carries an inline copy slated for the phase-5 teardown).
 */

import { v4 as uuidv4 } from 'uuid';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getFileUrl } from '@/lib/fileUrl';
import { rasterizePdfPage, PLAN_RASTER_LONG_SIDE } from '@/lib/pdfRaster';
import { FloorMapShape } from '../types';
import { storageSafeName } from '@/lib/storageName';
import { BUCKET_MAX_BYTES, bucketLimitMb } from '@/lib/bucketLimits';
import i18n from '@/i18n/config';

const t = (key: string, fallback: string, opts?: Record<string, unknown>) => i18n.t(key, fallback, opts) as string;

/** What the layer pickers will take: drawings arrive as either. */
export const UNDERLAY_ACCEPT = 'image/*,application/pdf';

const MAX_BYTES = BUCKET_MAX_BYTES['project-files'];

/** Rasterized pages land beside the originals, not loose in the project root. */
const DERIVED_FOLDER = 'Uppladdade filer';

export function isPdf(file: { type?: string; name?: string }): boolean {
  return (
    file.type === 'application/pdf' || /\.pdf$/i.test(file.name ?? '')
  );
}

export function isSupportedUnderlay(file: { type?: string; name?: string }): boolean {
  return Boolean(file.type?.startsWith('image/')) || isPdf(file);
}

/**
 * Decode the image's natural pixel size, capped to 800 on the long edge (the
 * same cap the renderer applies lazily). Materializing it here means every
 * layer has real world-unit dimensions from the start, so it can be scaled to
 * real measurements for tracing. Returns 0/0 if decoding fails — the renderer's
 * fallback still handles that case.
 */
async function decodeCappedSize(source: Blob): Promise<{ width: number; height: number }> {
  try {
    const bitmap = await createImageBitmap(source);
    const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
    const size = { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) };
    bitmap.close?.();
    return size;
  } catch {
    return { width: 0, height: 0 };
  }
}

function makeShape(
  storagePath: string,
  name: string,
  planId: string | undefined,
  viewCenter: { x: number; y: number },
  size: { width: number; height: number }
): FloorMapShape {
  // x/y is the TOP-LEFT corner, so dropping the raw view centre in there put
  // the drawing half off screen — you had to hunt for what you just added.
  // Centre it on the view instead. Size 0 (undecodable) keeps the old
  // behaviour rather than guessing an offset.
  const x = size.width ? viewCenter.x - size.width / 2 : viewCenter.x;
  const y = size.height ? viewCenter.y - size.height / 2 : viewCenter.y;
  return {
    id: uuidv4(),
    type: 'image',
    planId,
    coordinates: { x, y, width: size.width, height: size.height },
    imageUrl: storagePath,
    imageOpacity: 0.5,
    locked: false,
    zIndex: -100,
    name,
  };
}

/** Store a derived file (a rasterized page) beside the project's uploads. */
export async function uploadDerived(projectId: string, file: File): Promise<string> {
  const filePath = `projects/${projectId}/${DERIVED_FOLDER}/${Date.now()}-${storageSafeName(file.name)}`;
  const { error } = await supabase.storage.from('project-files').upload(filePath, file);
  if (error) throw error;
  return filePath;
}

/** Long side of a drawing kept in the browser: sharp enough to trace, small enough for the demo draft. */
const LOCAL_LONG_SIDE = 1600;

/** A picture as a data URL, scaled down: the layer of someone who may not store files (a guest in the demo). */
async function localDrawingUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LOCAL_LONG_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.8);
}

/**
 * Store a drawing's picture for the layer under the plan. When storage says no
 * (a guest in the demo may not upload), the picture stays in this browser
 * instead, said once, so dropping a photo never ends in "Kunde inte ladda upp".
 */
export async function storeDrawing(projectId: string, file: File): Promise<string> {
  try {
    return await uploadDerived(projectId, file);
  } catch {
    const url = await localDrawingUrl(file);
    toast.info(t('floormap.underlayStore.keptLocal', 'Bilden ligger bara i den här webbläsaren. Spara din ritning för att ha den kvar.'), { id: 'drawing-kept-local' });
    return url;
  }
}

/**
 * Upload a file the person just picked and return the layer shape.
 *
 * `pageNumber` only applies to PDFs; page 1 is the default, and a caller that
 * wants a different page has already asked (see UnderlayPicker).
 */
export async function uploadPlanImage(
  projectId: string,
  file: File,
  planId: string | undefined,
  viewCenter: { x: number; y: number },
  pageNumber = 1
): Promise<FloorMapShape | null> {
  if (!isSupportedUnderlay(file)) {
    toast.error(t('floormap.underlayStore.pickImageOrPdf', 'Välj en bild eller en PDF'));
    return null;
  }
  if (file.size > MAX_BYTES) {
    toast.error(t('floormap.underlayStore.tooLarge', 'Filen är större än {{mb}} MB', { mb: bucketLimitMb('project-files') }));
    return null;
  }
  try {
    let toStore = file;
    if (isPdf(file)) {
      // The layer is what "Rita av lagret" sends to the vision model, so it is
      // rendered for reading, not for a thumbnail.
      const raster = await rasterizePdfPage(file, pageNumber, { longSide: PLAN_RASTER_LONG_SIDE });
      if (!raster) {
        toast.error(t('floormap.underlayStore.pdfUnreadable', 'Kunde inte läsa PDF:en'));
        return null;
      }
      toStore = raster.file;
    }

    const storagePath = await storeDrawing(projectId, toStore);
    const size = await decodeCappedSize(toStore);
    return makeShape(storagePath, toStore.name, planId, viewCenter, size);
  } catch (error) {
    console.error('Error uploading image:', error);
    toast.error(t('floormap.underlayStore.uploadFailed', 'Kunde inte ladda upp'));
    return null;
  }
}

/**
 * Build a layer from a file the project ALREADY holds.
 *
 * Until this existed the only way onto the canvas was to upload again — so a
 * drawing that arrived with the folder import, or sits under the address's
 * papers, had to be downloaded and re-uploaded to be traced. Nothing was
 * missing except the path from one to the other.
 *
 * An image is referenced in place (no copy). A PDF cannot be, so the chosen
 * page is rendered and that PNG is stored alongside; the original is untouched.
 */
export async function planLayerFromStoredFile(
  projectId: string,
  storagePath: string,
  fileName: string,
  planId: string | undefined,
  viewCenter: { x: number; y: number },
  pageNumber = 1
): Promise<FloorMapShape | null> {
  try {
    const signed = await getFileUrl(storagePath);
    if (!signed) {
      toast.error(t('floormap.underlayStore.openFailed', 'Kunde inte öppna filen'));
      return null;
    }
    const blob = await (await fetch(signed)).blob();

    if (isPdf({ type: blob.type, name: fileName })) {
      const raster = await rasterizePdfPage(
        new File([blob], fileName, { type: 'application/pdf' }),
        pageNumber,
        { longSide: PLAN_RASTER_LONG_SIDE }
      );
      if (!raster) {
        toast.error(t('floormap.underlayStore.pdfUnreadable', 'Kunde inte läsa PDF:en'));
        return null;
      }
      const derivedPath = await uploadDerived(projectId, raster.file);
      const size = await decodeCappedSize(raster.file);
      return makeShape(derivedPath, raster.file.name, planId, viewCenter, size);
    }

    // Already an image: point at it where it lies rather than making a copy.
    const size = await decodeCappedSize(blob);
    return makeShape(storagePath, fileName, planId, viewCenter, size);
  } catch (error) {
    console.error('Error placing stored file as layer:', error);
    toast.error(t('floormap.underlayStore.placeFailed', 'Kunde inte lägga in filen'));
    return null;
  }
}

/** How many pages a stored PDF has, so the picker can offer a choice. */
export async function storedPdfPageCount(storagePath: string, fileName: string): Promise<number> {
  try {
    const signed = await getFileUrl(storagePath);
    if (!signed) return 1;
    const blob = await (await fetch(signed)).blob();
    const raster = await rasterizePdfPage(
      new File([blob], fileName, { type: 'application/pdf' }),
      1,
      // Tiny render: we only want the page count, not the picture.
      120
    );
    return raster?.pageCount ?? 1;
  } catch {
    return 1;
  }
}
