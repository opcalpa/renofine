/**
 * Stav (domen 8 dec § 5): Platsbyggt's second card beside Skiva. A stav has a length and a cross-section; its Form
 * changes only the section, so it is a row on the thing, not a card of its own. The cut list names it the way the
 * builders' merchant sells it ("Regel 45 × 45 · 2 100 mm", "Kvartsstav 15 × 15 · 900 mm").
 *
 * The section is stored as the object's depth (across) and height (up); the length is its width. Pure: no store.
 */

import type { FloorMapShape } from '../../types';

export const ROD_ID = 'custom_rod';
export const ROD_FORMS = ['square', 'round', 'half', 'quarter', 'tube', 'angle'] as const;
export type RodForm = (typeof ROD_FORMS)[number];

export const isRod = (s: FloorMapShape) => s.metadata?.unifiedObjectId === ROD_ID;

export function rodFormOf(meta: Record<string, unknown> | undefined): RodForm {
  const f = meta?.form;
  return (ROD_FORMS as readonly string[]).includes(f as string) ? (f as RodForm) : 'square';
}

/** Quick sizes, across × up (mm); a round one is its diameter. */
export const ROD_SIZES: { form: RodForm; across: number; up: number }[] = [
  { form: 'square', across: 45, up: 45 },
  { form: 'square', across: 22, up: 45 },
  { form: 'square', across: 45, up: 95 },
  { form: 'round', across: 28, up: 28 },
];

/** The section that belongs to a form, from the across measure kept when the form is changed. */
export function rodSizeFor(form: RodForm, across: number, up: number): { across: number; up: number } {
  if (form === 'round' || form === 'tube' || form === 'quarter') return { across, up: across };
  if (form === 'half') return { across, up: Math.max(1, Math.round(across / 2)) };
  return { across, up };
}

/** What a stav is made of: wood (the default) or steel. A metal angle is a profile, a wooden one a list. */
export const ROD_MATERIALS = ['wood', 'steel'] as const;
const METAL = new Set(['steel']);

/** The trade's word, as an i18n key with a Swedish fallback. */
export function rodTradeName(form: RodForm, across: number, up: number, material: string | null): { key: string; fallback: string } {
  switch (form) {
    case 'square':
      return Math.min(across, up) >= 45 ? { key: 'rod.trade.regel', fallback: 'Regel' } : { key: 'rod.trade.ribba', fallback: 'Ribba' };
    case 'round':
      return { key: 'rod.trade.round', fallback: 'Rundstav' };
    case 'half':
      return { key: 'rod.trade.half', fallback: 'Halvrundstav' };
    case 'quarter':
      return { key: 'rod.trade.quarter', fallback: 'Kvartsstav' };
    case 'tube':
      return { key: 'rod.trade.tube', fallback: 'Rör' };
    case 'angle':
      return material && METAL.has(material)
        ? { key: 'rod.trade.angleMetal', fallback: 'Vinkelprofil' }
        : { key: 'rod.trade.angle', fallback: 'Vinkellist' };
  }
}

/** "45 × 45" or "Ø 28". */
export const rodSectionLabel = (form: RodForm, across: number, up: number) =>
  form === 'round' || form === 'tube' ? `Ø ${Math.round(across)}` : `${Math.round(across)} × ${Math.round(up)}`;

export interface RodSection {
  outer: { a: number; b: number }[];
  hole?: { a: number; b: number }[];
}

const arc = (ca: number, cb: number, ra: number, rb: number, from: number, to: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / n;
    return { a: ca + ra * Math.cos(t), b: cb + rb * Math.sin(t) };
  });

/**
 * The cross-section, centred: a across (−d/2…d/2), b up (−h/2…h/2). A half-round lies on its flat side, a quarter
 * has its corner at the back bottom, an angle its legs along the bottom and the back.
 */
export function rodSection(form: RodForm, d: number, h: number): RodSection {
  const x0 = -d / 2, x1 = d / 2, y0 = -h / 2, y1 = h / 2;
  switch (form) {
    case 'round':
      return { outer: arc(0, 0, d / 2, h / 2, 0, 2 * Math.PI, 32).slice(0, -1) };
    case 'tube': {
      const wall = Math.max(1.5, Math.min(d, h) * 0.08);
      return {
        outer: arc(0, 0, d / 2, h / 2, 0, 2 * Math.PI, 32).slice(0, -1),
        hole: arc(0, 0, d / 2 - wall, h / 2 - wall, 0, 2 * Math.PI, 32).slice(0, -1),
      };
    }
    case 'half':
      return { outer: arc(0, y0, d / 2, h, 0, Math.PI, 24) };
    case 'quarter':
      return { outer: [{ a: x0, b: y0 }, ...arc(x0, y0, d, h, 0, Math.PI / 2, 16)] };
    case 'angle': {
      const t = Math.max(2, Math.min(d, h) * 0.15);
      return {
        outer: [
          { a: x0, b: y0 },
          { a: x1, b: y0 },
          { a: x1, b: y0 + t },
          { a: x0 + t, b: y0 + t },
          { a: x0 + t, b: y1 },
          { a: x0, b: y1 },
        ],
      };
    }
    default:
      return { outer: [{ a: x0, b: y0 }, { a: x1, b: y0 }, { a: x1, b: y1 }, { a: x0, b: y1 }] };
  }
}

/** Form for a search word: "kvartsstav" places the Stav as a quarter-round. */
export function rodSearchForm(query: string): RodForm | null {
  const q = query.toLowerCase();
  if (/kvarts/.test(q)) return 'quarter';
  if (/halvrund/.test(q)) return 'half';
  if (/rundstav|rundlist|\bround\b/.test(q)) return 'round';
  if (/rör|\btube\b/.test(q)) return 'tube';
  if (/vinkel|\bangle\b/.test(q)) return 'angle';
  if (/regel|ribba|läkt/.test(q)) return 'square';
  return null;
}

/** The Form row's value and the cut list's words: "Regel 45 × 45 · 2 100 mm". */
export function rodLine(form: RodForm, across: number, up: number, lengthMM: number, material: string | null, word: (key: string, fallback: string) => string): string {
  const name = rodTradeName(form, across, up, material);
  return `${word(name.key, name.fallback)} ${rodSectionLabel(form, across, up)} · ${Math.round(lengthMM).toLocaleString('sv-SE')} mm`;
}

/** The updates for a new form: the across measure kept, the section made to fit (a round one as high as it is wide). */
export function rodFormUpdates(shape: FloorMapShape, form: RodForm, across: number, up: number): Partial<FloorMapShape> {
  const size = rodSizeFor(form, across, up);
  return rodSizeUpdates(shape, { form, ...size });
}

/** Set form and section in one step: depth across, height up; a stav keeps its length. */
export function rodSizeUpdates(shape: FloorMapShape, next: { form: RodForm; across: number; up: number }): Partial<FloorMapShape> {
  const meta = shape.metadata ?? {};
  return {
    metadata: { ...meta, form: next.form === 'square' ? undefined : next.form, customDepthMM: next.across, elevationHeight: next.up },
    ...(shape.wallRelative ? { wallRelative: { ...shape.wallRelative, height: next.up } } : {}),
  };
}

/** A stav's usual section per form, as the shop sells it (mm, across × up). */
const SEARCH_SIZES: Record<RodForm, { across: number; up: number }> = {
  square: { across: 45, up: 45 },
  round: { across: 28, up: 28 },
  half: { across: 18, up: 9 },
  quarter: { across: 15, up: 15 },
  tube: { across: 25, up: 25 },
  angle: { across: 30, up: 30 },
};

/** The metadata a library search puts on a new stav ("kvartsstav" → Kvartsrund 15 × 15), or null. */
export function rodSearchMetadata(query: string): Record<string, unknown> | null {
  const form = rodSearchForm(query);
  if (!form || form === 'square') return null;
  const size = SEARCH_SIZES[form];
  return { form, customDepthMM: size.across, elevationHeight: size.up };
}
