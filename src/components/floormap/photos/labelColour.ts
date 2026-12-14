/**
 * A thing's colour, read from the photo reading's own words ("beige tresitssoffa", "runt matbord i teak"): the reading
 * gives each thing a label, never a colour of its own, so the furniture stood out from the photos stayed white boxes in
 * 3D (kort furniture-colour-from-photos-2026-12-14, Plan B: no new question to the model). Only plain words; a label
 * without one gives null and the thing keeps its own look.
 */
const WORDS: [RegExp, string, string][] = [
  // Wood first: "vitlaserad ek" is oak, not white.
  [/teak/, '#9a6a3f', 'teak'],
  [/valnöt|nötträ/, '#6b4a33', 'valnöt'],
  [/\bek\b|ekträ|ekfaner|i ek|av ek/, '#c49a6c', 'ek'],
  [/björk/, '#dcc39a', 'björk'],
  [/furu|tall/, '#d9b47c', 'furu'],
  [/bok\b|bokträ/, '#d2a87c', 'bok'],
  [/\bträ\b|trä/, '#b8895a', 'trä'],
  [/svart/, '#2b2b2b', 'svart'],
  [/antracit|mörkgrå/, '#4a4d52', 'mörkgrå'],
  [/ljusgrå/, '#c9c9c6', 'ljusgrå'],
  [/grå/, '#8f9193', 'grå'],
  [/beige|sand|havre/, '#d8c8ae', 'beige'],
  [/brun|cognac|konjak/, '#7a5236', 'brun'],
  [/grön|oliv|salvia/, '#7d8b6a', 'grön'],
  [/blå|marin/, '#4f6a8a', 'blå'],
  [/rosa|aprikos/, '#d9a8a0', 'rosa'],
  [/röd|vinröd/, '#8e3b36', 'röd'],
  [/gul|senap|ockra/, '#c9a347', 'gul'],
  [/vit\b|vita\b|vitt\b|vit /, '#f2f0eb', 'vit'],
];

export function colourFromLabel(label: string | null | undefined): { hex: string; name: string } | null {
  const text = ` ${(label ?? '').toLowerCase()} `;
  for (const [re, hex, name] of WORDS) if (re.test(text)) return { hex, name };
  return null;
}
