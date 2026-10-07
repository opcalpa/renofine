import { originalNameFromStored } from './importKeys';

/**
 * The name a person reads, not the key storage keeps.
 *
 * Stored names carry an upload timestamp (`1787605535834-`) and underscores
 * where the upload sanitiser replaced spaces. Both are noise in a list: the
 * timestamp is the first fourteen characters of every row and says nothing a
 * date column does not. The storage key itself is never touched — only what is
 * shown. `title` attributes should still carry the full stored name.
 */
export function displayFileName(storedName: string): string {
  const original = originalNameFromStored(storedName);
  const dot = original.lastIndexOf('.');
  const base = dot > 0 ? original.slice(0, dot) : original;
  const ext = dot > 0 ? original.slice(dot) : '';
  const readable = base.replace(/_+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  return (readable || base) + ext;
}
