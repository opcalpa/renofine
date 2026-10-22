/**
 * Firmans prislista, the pure half (BACKLOG company-price-list-articles):
 * which key a counted thing has, and what a count costs at the firm's price.
 * No Supabase here, so the planner's counter and the unit tests can read it.
 *
 * A key is `kind` + `key`: an object counted on the drawing is keyed by its
 * definition id, so "Dubbeluttag" in one project is the same article in the
 * next; work is keyed by what the drawing measures (floor, net wall,
 * skirting), the three quantities the quote can take from a room.
 */

export type PriceKind = 'object' | 'work' | 'material';
export type PriceUnit = 'st' | 'm2' | 'm' | 'h';

export interface PriceItem {
  id: string;
  kind: PriceKind;
  key: string;
  title: string;
  unit: PriceUnit;
  /** ex moms, kr per unit; null = not priced yet. */
  unitPriceExVat: number | null;
  hoursPerUnit: number | null;
}

/**
 * Work the drawing measures per room, with the unit the quote row gets. `wall_sqm` is the whole net
 * wall (the quote's "Vägg"); the room's Artiklar split it into tiles (and stone, panel) up to the
 * band and paint above it (`editor/takeoff/roomArticles.ts`).
 */
export const WORK_KEYS = {
  floor_sqm: 'm2',
  wall_sqm: 'm2',
  skirting_m: 'm',
  tile_sqm: 'm2',
  stone_sqm: 'm2',
  panel_sqm: 'm2',
  paint_sqm: 'm2',
  cornice_m: 'm',
  plinth_m: 'm',
  worktop_m: 'm',
} as const satisfies Record<string, PriceUnit>;
export type WorkKey = keyof typeof WORK_KEYS;

export const priceKey = (kind: PriceKind, key: string) => `${kind}:${key}`;

export type PriceIndex = Map<string, PriceItem>;

export function indexPrices(items: PriceItem[]): PriceIndex {
  return new Map(items.map((i) => [priceKey(i.kind, i.key), i]));
}

export function priceOf(index: PriceIndex, kind: PriceKind, key: string): number | null {
  return index.get(priceKey(kind, key))?.unitPriceExVat ?? null;
}

export interface ArticleLine {
  kind: PriceKind;
  key: string;
  quantity: number;
  unit: PriceUnit;
  unitPriceExVat: number | null;
  /** quantity × price, rounded to whole kronor; null when unpriced. */
  totalExVat: number | null;
}

export function articleLine(index: PriceIndex, kind: PriceKind, key: string, quantity: number, unit: PriceUnit): ArticleLine {
  const price = priceOf(index, kind, key);
  return { kind, key, quantity, unit, unitPriceExVat: price, totalExVat: price === null ? null : Math.round(quantity * price) };
}

/** Sum of the priced lines, and how many are still without a price. */
export function articleSum(lines: ArticleLine[]): { totalExVat: number; unpriced: number } {
  let totalExVat = 0;
  let unpriced = 0;
  for (const l of lines) {
    if (l.totalExVat === null) unpriced++;
    else totalExVat += l.totalExVat;
  }
  return { totalExVat, unpriced };
}

/** A typed price: "450", "1 250", "99,50" → number; empty → null (clears it); garbage → undefined. */
export function parsePrice(text: string): number | null | undefined {
  const t = text.replace(/\s|kr/gi, '').replace(',', '.');
  if (!t) return null;
  const v = Number(t);
  return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : undefined;
}
