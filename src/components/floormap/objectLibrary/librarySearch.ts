/**
 * The library's search: what matches, and in what order. A query that is a
 * plan code ("SK", "TS", "KS") puts the object marked that way first, since
 * the short code also sits inside many names (sk in skåp, diskmaskin).
 *
 * Pure: the caller hands in the translated name and code.
 */

import type { UnifiedObjectDefinition } from './types';

/** Swedish builds words together ("säng" is in dubbelsäng), so a part of a word counts, but only at its end or start: "vas" is not in diskvask. */
const partOf = (text: string, q: string): boolean =>
  text.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(q) || word.endsWith(q)) || (q.includes(' ') && text.includes(q));

/** 4 = the code drawn in its box, 3 = a tag exactly, 2 = the name starts with it, 1 = a word in name or tags starts or ends with it, 0 = no match. */
export function searchScore(obj: UnifiedObjectDefinition, query: string, label: { name: string; code?: string }): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const name = label.name.toLowerCase();
  const tags = obj.tags.map((tag) => tag.toLowerCase());
  if (label.code?.toLowerCase() === q) return 4;
  if (tags.includes(q)) return 3;
  if (name.startsWith(q) || obj.name.toLowerCase().startsWith(q)) return 2;
  if (partOf(name, q) || partOf(obj.name.toLowerCase(), q) || tags.some((tag) => partOf(tag, q))) return 1;
  return 0;
}

/** Categories holding a match, the best match's category first, its objects best first (otherwise in catalog order). */
export function searchCategories<C extends { objects: UnifiedObjectDefinition[] }>(
  categories: C[],
  query: string,
  labelOf: (obj: UnifiedObjectDefinition) => { name: string; code?: string },
): C[] {
  return categories
    .map((category, order) => {
      const scored = category.objects
        .map((obj, i) => ({ obj, i, score: searchScore(obj, query, labelOf(obj)) }))
        .filter((s) => s.score > 0)
        .sort((a, b) => b.score - a.score || a.i - b.i);
      return { category: { ...category, objects: scored.map((s) => s.obj) }, best: scored[0]?.score ?? 0, order };
    })
    .filter((c) => c.best > 0)
    .sort((a, b) => b.best - a.best || a.order - b.order)
    .map((c) => c.category)
    .reduce<{ out: C[]; seen: Set<string> }>(
      // A card shown on two shelves (Spegel under Badrum and among the furniture) is found once, on the first.
      ({ out, seen }, category) => {
        const objects = category.objects.filter((o) => !seen.has(o.id));
        objects.forEach((o) => seen.add(o.id));
        return { out: objects.length ? [...out, { ...category, objects }] : out, seen };
      },
      { out: [], seen: new Set() },
    ).out;
}
