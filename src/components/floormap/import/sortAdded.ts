/**
 * Lägg in (beslut-fable-2026-11-26-renaida-vagen-in.md § 1, 5): what was added, sorted into heaps without a
 * model. The sure needs no question: a PDF, a screenshot or a picture without camera data is a drawing; a file
 * named like a receipt is a receipt. Only a camera photo may be either a room or a photographed sketch, so it
 * is the one thing asked, once for all of them, unless where it was dropped already says (on a room).
 */

export type AddedKind = 'drawing' | 'photos' | 'receipt' | 'unsure';

export interface AddedFile {
  file: File;
  kind: AddedKind;
}

const RECEIPT_NAME = /(kvitto|faktura|receipt|invoice|offert|quote|orderbekr|följesedel|foljesedel)/i;
const HEIF = /\.(heic|heif)$/i;

/** Whether a JPEG's EXIF names the camera that took it (tag 0x010F Make). Pure, on the file's first bytes. */
export function jpegHasCameraMake(bytes: Uint8Array): boolean {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let i = 2;
  while (i + 4 < bytes.length) {
    if (bytes[i] !== 0xff) return false;
    const marker = bytes[i + 1];
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (marker === 0xe1 && String.fromCharCode(...bytes.slice(i + 4, i + 8)) === 'Exif') {
      const t = i + 10; // TIFF header
      const little = bytes[t] === 0x49;
      const u16 = (o: number) => (little ? bytes[o] | (bytes[o + 1] << 8) : (bytes[o] << 8) | bytes[o + 1]);
      const u32 = (o: number) => (little ? u16(o) + u16(o + 2) * 65536 : u16(o) * 65536 + u16(o + 2));
      const ifd = t + u32(t + 4);
      const n = u16(ifd);
      for (let k = 0; k < n; k++) if (u16(ifd + 2 + k * 12) === 0x010f) return true;
      return false;
    }
    if (marker === 0xda) return false; // image data: no EXIF before it
    i += 2 + len;
  }
  return false;
}

/** A photo from a camera (phone or camera), not a screenshot or an exported picture. */
export async function isCameraPhoto(file: File): Promise<boolean> {
  if (HEIF.test(file.name) || /hei[cf]/.test(file.type)) return true;
  if (!/jpe?g/i.test(file.type) && !/\.jpe?g$/i.test(file.name)) return false;
  try {
    return jpegHasCameraMake(new Uint8Array(await file.slice(0, 131072).arrayBuffer()));
  } catch {
    return false;
  }
}

/** The kind of one file, given whether it is a camera photo (read beforehand: it is async). */
export function kindOf(file: { name: string; type?: string }, camera: boolean): AddedKind | null {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const isImage = (file.type ?? '').startsWith('image/') || /\.(png|jpe?g|webp|gif|heic|heif)$/i.test(file.name);
  if (!isPdf && !isImage) return null;
  if (RECEIPT_NAME.test(file.name)) return 'receipt';
  if (isPdf || !camera) return 'drawing';
  return 'unsure';
}

export async function sortAdded(files: File[], droppedOnRoom = false): Promise<{ sorted: AddedFile[]; other: number }> {
  const sorted: AddedFile[] = [];
  let other = 0;
  for (const file of files) {
    const kind = kindOf(file, await isCameraPhoto(file));
    if (!kind) other++;
    // On a room, a camera photo is a photo of that room: nothing to ask.
    else sorted.push({ file, kind: kind === 'unsure' && droppedOnRoom ? 'photos' : kind });
  }
  return { sorted, other };
}

/** Nothing but drawings: the road as before, straight to the drawing import. */
export const onlyDrawings = (sorted: AddedFile[]) => sorted.length > 0 && sorted.every((f) => f.kind === 'drawing');
