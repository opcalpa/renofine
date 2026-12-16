/**
 * A zip opened in the browser, without a library: a folder that came by mail or from a file service is a folder
 * (BACKLOG folder-picks-the-best-photos-2026-12-16). Stored and deflated entries, which is what Finder, Windows,
 * Google Drive, Dropbox and WeTransfer write. Anything else in it (encrypted, zip64) is left out and counted.
 */
import type { DroppedFile } from './dropTree';

export const isZip = (file: { name: string; type?: string }) => /\.zip$/i.test(file.name) || /^application\/(x-)?zip/.test(file.type ?? '');

const MAX_FILES = 1000;
const MAX_FILE_BYTES = 60 * 1024 * 1024;
const MAX_TOTAL_BYTES = 1500 * 1024 * 1024;

const TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf',
};

async function inflate(blob: Blob, size: number): Promise<Blob | null> {
  const reader = blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts: BlobPart[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.byteLength;
    // More than it said it would be: a bomb, not a photo.
    if (got > size) {
      await reader.cancel();
      return null;
    }
    parts.push(value as BlobPart);
  }
  return new Blob(parts);
}

/** The files in a zip with the folders they lay in, and how many could not be opened. */
export async function unzip(zip: File): Promise<{ files: DroppedFile[]; failed: number }> {
  // The directory's address stands in the last 64 kB.
  const tailAt = Math.max(0, zip.size - 65_557);
  const tail = new DataView(await zip.slice(tailAt).arrayBuffer());
  let end = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--)
    if (tail.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  if (end < 0) throw new Error('not a zip');
  const count = tail.getUint16(end + 10, true);
  const size = tail.getUint32(end + 12, true);
  const start = tail.getUint32(end + 16, true);
  const dir = new DataView(await zip.slice(start, start + size).arrayBuffer());

  const files: DroppedFile[] = [];
  let failed = 0;
  let total = 0;
  let at = 0;
  for (let n = 0; n < count && at + 46 <= dir.byteLength; n++) {
    if (dir.getUint32(at, true) !== 0x02014b50) break;
    const flags = dir.getUint16(at + 8, true);
    const method = dir.getUint16(at + 10, true);
    const packed = dir.getUint32(at + 20, true);
    const bytes = dir.getUint32(at + 24, true);
    const nameLen = dir.getUint16(at + 28, true);
    const header = dir.getUint32(at + 42, true);
    const path = new TextDecoder().decode(new Uint8Array(dir.buffer, dir.byteOffset + at + 46, nameLen)).replace(/\\/g, '/').normalize('NFC');
    at += 46 + nameLen + dir.getUint16(at + 30, true) + dir.getUint16(at + 32, true);

    const name = path.split('/').pop() ?? '';
    // Folders, hidden files and the twin macOS writes for every file.
    if (!name || name.startsWith('.') || path.startsWith('__MACOSX/')) continue;
    if (flags & 1 || (method !== 0 && method !== 8) || bytes > MAX_FILE_BYTES || total + bytes > MAX_TOTAL_BYTES || files.length >= MAX_FILES) {
      failed++;
      continue;
    }
    // Only what is opened counts: two films skipped for their size used to close the door on every photo after them.
    total += bytes;
    try {
      const local = new DataView(await zip.slice(header, header + 30).arrayBuffer());
      const from = header + 30 + local.getUint16(26, true) + local.getUint16(28, true);
      const raw = zip.slice(from, from + packed);
      const blob = method === 8 ? await inflate(raw, bytes) : raw;
      if (!blob) throw new Error('larger than it said');
      const type = TYPES[name.split('.').pop()?.toLowerCase() ?? ''] ?? '';
      files.push({ file: new File([blob], name, { type, lastModified: zip.lastModified }), relativePath: path });
    } catch (e) {
      console.error('unzip: could not open', name, e);
      failed++;
    }
  }
  return { files, failed };
}

/** Every zip among the files opened where it lies; the rest as they are. */
export async function openZips(files: DroppedFile[]): Promise<{ files: DroppedFile[]; failed: number }> {
  const out: DroppedFile[] = [];
  let failed = 0;
  for (const f of files) {
    if (!isZip(f.file)) {
      out.push(f);
      continue;
    }
    try {
      const opened = await unzip(f.file);
      out.push(...opened.files);
      failed += opened.failed;
    } catch (e) {
      console.error('unzip: not a zip that can be opened', e);
      failed++;
    }
  }
  return { files: out, failed };
}
