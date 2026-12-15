/**
 * What was dropped or picked, made ready for Lägg in: zips opened, and the folder each file lay in remembered
 * ("Kök" beside a photo says more than the photo may; the sorting of photos by room reads it).
 */
import type { DroppedFile } from '@/lib/dropTree';
import { isZip, openZips } from '@/lib/unzip';

const folders = new WeakMap<File, string>();

/** The folder a file lay in, when it lay in one. */
export const folderOf = (file: File): string | undefined => folders.get(file);

/** The files as the planner takes them: every zip opened, hidden files gone. `failed` = in a zip, not possible to open. */
export async function openAdded(dropped: DroppedFile[]): Promise<{ files: File[]; failed: number }> {
  const opened = dropped.some((d) => isZip(d.file)) ? await openZips(dropped) : { files: dropped, failed: 0 };
  for (const { file, relativePath } of opened.files) {
    const parts = relativePath.split('/');
    if (parts.length > 1) folders.set(file, parts[parts.length - 2]);
  }
  return { files: opened.files.map((d) => d.file), failed: opened.failed };
}

/** Files from a file field: a picked folder carries its path, loose files have none. */
export const pickedFiles = (list: Iterable<File> | null): DroppedFile[] =>
  [...(list ?? [])].filter((f) => !f.name.startsWith('.')).map((file) => ({ file, relativePath: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name }));
