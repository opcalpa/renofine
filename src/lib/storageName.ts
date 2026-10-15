/**
 * A file name Supabase Storage accepts as part of a key. Storage rejects
 * anything outside plain ASCII ("Invalid key"), so "05 Lägenhet 3 rok (Simon
 * Crest).pdf" failed to upload as a plan layer with only a brief toast
 * (Carl 2026-10-15). Letters keep their base (ä → a), everything else that
 * is not a letter, digit, dot, dash or underscore becomes "_".
 */
export function storageSafeName(name: string): string {
  const base = name.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const safe = base.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  return safe || 'fil';
}
