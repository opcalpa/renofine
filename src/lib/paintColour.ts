/**
 * A colour as a painter needs it: the hex the drawing shows, plus the code,
 * make and product that decide what goes on the wall ("NCS S 0502-Y · Alcro
 * Bestå"). Every surface that takes a colour — a wall side, a room's walls, an
 * object — stores this one shape next to the hex it already had, so the plan,
 * the wall view and 3D keep reading hex while instructions read the label.
 *
 * NCS has no open colour table, so a code never invents a hex: the person
 * picks the nearest swatch for the drawing and the code is what counts.
 */

export interface PaintColour {
  /** #rrggbb for drawing; optional when only a code is known. */
  hex?: string | null;
  /** NCS / RAL / maker's own code, normalised ("NCS S 0502-Y", "RAL 9010"). */
  code?: string | null;
  /** Make, e.g. "Alcro", "Beckers", "Jotun". */
  brand?: string | null;
  /** Product / finish, e.g. "Bestå matt", "Scotte 7". */
  product?: string | null;
  /** Where to buy or read about it — the same link on every material and object. */
  url?: string | null;
}

/** Everything but the hex: the record kept beside a surface's drawing hex. */
export type PaintSpec = Omit<PaintColour, 'hex'>;

const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;

/** "#ABC" / "abc" / "#aabbcc" → "#aabbcc"; anything else → null. */
export function normaliseHex(value: string | null | undefined): string | null {
  const m = value?.trim().match(HEX);
  if (!m) return null;
  const h = m[1].toLowerCase();
  return `#${h.length === 3 ? h.split('').map((c) => c + c).join('') : h}`;
}

const NCS = /^(?:NCS\s*)?(S\s*)?(\d{4})\s*-\s*([NRGBY]\d{0,2}[RGBY]?)$/i;
const RAL = /^RAL\s*(\d{4})$/i;

/**
 * Tidies a typed colour code: "s 0502-y" → "NCS S 0502-Y", "ral9010" →
 * "RAL 9010". Codes it does not recognise come back trimmed, as typed — a
 * maker's own code ("Alcro 1234") is just as valid.
 */
export function normaliseCode(value: string | null | undefined): string | null {
  const v = value?.trim().replace(/\s+/g, ' ');
  if (!v) return null;
  const ncs = v.match(NCS);
  if (ncs) return `NCS ${ncs[1] ? 'S ' : ''}${ncs[2]}-${ncs[3].toUpperCase()}`;
  const ral = v.match(RAL);
  if (ral) return `RAL ${ral[1]}`;
  return v;
}

/** Whether a code reads as a known standard (for a gentle "kontrollera koden" hint). */
export const isStandardCode = (code: string | null | undefined) => !!code && (NCS.test(code) || RAL.test(code));

/** The words a painter reads: "NCS S 0502-Y · Alcro Bestå matt". Null when there is nothing but a hex. */
export function paintLabel(p: PaintColour | null | undefined): string | null {
  if (!p) return null;
  const make = [p.brand, p.product].filter((s) => s?.trim()).join(' ');
  const parts = [p.code?.trim(), make].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/** A record with nothing in it is no colour. */
export function cleanPaint(p: PaintColour | null | undefined): PaintColour | null {
  if (!p) return null;
  const out: PaintColour = {};
  const hex = normaliseHex(p.hex);
  if (hex) out.hex = hex;
  const code = normaliseCode(p.code);
  if (code) out.code = code;
  if (p.brand?.trim()) out.brand = p.brand.trim();
  if (p.product?.trim()) out.product = p.product.trim();
  const url = normaliseUrl(p.url);
  if (url) out.url = url;
  return Object.keys(out).length ? out : null;
}

/**
 * Reads what older data stored as one string — a hex from the plan, or text
 * typed in Rumsdetaljer ("NCS S 0502-Y", "vit") — as a record.
 */
export function paintFromLegacy(value: string | null | undefined, record?: PaintColour | null): PaintColour | null {
  if (record) return cleanPaint(record);
  const v = value?.trim();
  if (!v) return null;
  const hex = normaliseHex(v);
  return hex ? { hex } : { code: normaliseCode(v) };
}

/** "byggmax.se/x" → "https://byggmax.se/x"; text that is no address → null. */
export function normaliseUrl(value: string | null | undefined): string | null {
  const v = value?.trim();
  if (!v || /\s/.test(v)) return null;
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    return u.hostname.includes('.') ? u.toString() : null;
  } catch {
    return null;
  }
}

/** The record without its hex; null when it says nothing beyond the hex. */
export function paintSpecOf(p: PaintColour | null | undefined): PaintSpec | null {
  if (!p) return null;
  const { hex: _hex, ...rest } = p;
  return paintLabel(rest) || rest.url ? rest : null;
}

/** What a room's wall_spec stores: a readable main_color plus the record. */
export function wallSpecPaintFields(hex: string | null, spec: PaintSpec | null): { main_color?: string; main_color_paint?: PaintColour } {
  const paint = cleanPaint({ ...spec, hex });
  if (!paint) return { main_color: undefined, main_color_paint: undefined };
  // Older readers (worker view, checklists, rooms table) read main_color: give
  // them the code when there is one, else the hex.
  return { main_color: paintLabel(paint) ?? paint.hex ?? undefined, main_color_paint: paint };
}

export const samePaint = (a: PaintColour | null | undefined, b: PaintColour | null | undefined) =>
  (a?.hex ?? null) === (b?.hex ?? null) &&
  (a?.code ?? null) === (b?.code ?? null) &&
  (a?.brand ?? null) === (b?.brand ?? null) &&
  (a?.product ?? null) === (b?.product ?? null) &&
  (a?.url ?? null) === (b?.url ?? null);
