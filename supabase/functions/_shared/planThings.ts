/**
 * What a drawn thing on a broker's plan IS, read from a cut-out around it (beslut 12 dec, importens steg § 2 (A)):
 * the drawing says where a box is and how big, the vision model says what it is. Sorting by size in mm wobbled
 * with the scale (23 of 81 things changed kind or vanished at ±3 % in length, 13 pictures); the model named
 * 32 of 32 cut-outs right, twice. The edge function `read-plan-names` (kind 'things'), the app and the eval
 * `evals/run-picture-import.mjs --things` all read this file, so the eval measures the prompt that ships.
 *
 * Plain TypeScript without Deno imports: Node 24 strips the types when the eval imports it.
 */

/** The words the model answers with. Words the planner has no thing for (stairs, floor …) drop the box. */
export const THING_WORDS = [
  'toilet', 'basin', 'shower', 'bathtub', 'wardrobe', 'cupboard', 'fridge_freezer', 'washing_machine', 'hob',
  'kitchen_sink', 'counter', 'stairs', 'door_swing', 'floor', 'other',
] as const;
export type ThingWord = (typeof THING_WORDS)[number];

/** Cut-outs in one call: a home has 5–30 boxes (13 pictures, 12 Dec). */
export const MAX_THINGS = 40;

export const THINGS_PROMPT = `Each picture above is a small cut-out of the same floor plan (a sale plan). A small red dot in the middle of each marks one spot. For each picture: what is drawn at its red dot? Letters written in a box name it: G or L = wardrobe, SK, ST or S = cupboard, K, F or K/F = fridge_freezer, TM or TT = washing_machine. "counter" is a kitchen or laundry worktop with nothing set in it at the dot; a "shower" is a square of floor with a drain and a shower head or mixer on its wall, a dot on its drain is the shower; "floor" is empty floor; "other" is anything else (a bed, a sofa, a table, a fireplace). Look at each picture on its own. Answer with one line per picture, in order, of the form "<number>: <word>", the word from: ${THING_WORDS.join(', ')}. Nothing after the last line.`;

/** The Messages API body: each cut-out (PNG, base64) numbered, then the question. */
export function thingsRequest(model: string, crops: string[]) {
  const content: unknown[] = [];
  crops.slice(0, MAX_THINGS).forEach((data, i) => {
    content.push({ type: 'text', text: `Picture ${i + 1}:` });
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data } });
  });
  content.push({ type: 'text', text: THINGS_PROMPT });
  return { model, max_tokens: 3000, messages: [{ role: 'user', content }] };
}

/** One word per cut-out, in order; null where the answer has no known word for it. */
export function parseThings(text: string, count: number): (ThingWord | null)[] {
  const out: (ThingWord | null)[] = Array.from({ length: Math.min(count, MAX_THINGS) }, () => null);
  for (const m of text.matchAll(/^\s*(?:picture\s*)?(\d+)\s*[:.)-]\s*\**\s*([a-z_]+)/gimu)) {
    const i = Number(m[1]) - 1;
    const word = m[2].toLowerCase() as ThingWord;
    if (i >= 0 && i < out.length && (THING_WORDS as readonly string[]).includes(word)) out[i] = word;
  }
  return out;
}
