/**
 * Pelarens form (domen 8 dec § 5): one card, Pelare, with Form Rund · Halvrund · Kvartsrund · Kantig on the thing
 * (`metadata.form`, the field a table's form uses). The diameter stays when the form changes: a Ø 300 round becomes a
 * half 300 × 150 against the wall, a quarter 150 × 150 in the corner, a square 300 × 300. The old half-round card in
 * saved drawings reads as Pelare with the form Halvrund, and becomes the card Pelare the first time its form is set.
 * The search points to the form: "halvpelare" and "pilaster" put the card out half-round.
 */

import { ROD_ID, rodSearchMetadata } from './rodForm';
import type { FloorMapShape } from '../../types';
import type { UnifiedObjectDefinition } from '../../objectLibrary/types';
import { getUnifiedObjectById } from '../../objectLibrary';
import { PILLAR_FORMS, type PillarForm } from '../../objectLibrary/grammar/types';
import { pillarFormOf } from '../../objectLibrary/grammar/buildingRules';
import { getObjectDef, objectDimensionsMM } from './objectModel';
import { retypeUpdates } from './objectRetype';

export const PILLAR_ID = 'structure_pillar';

export const isPillar = (shape: FloorMapShape): boolean => getObjectDef(shape)?.grammar?.kind === 'pillar';

/** The form the pillar has: its own, else its card's. */
export function pillarFormOfShape(shape: FloorMapShape): PillarForm | null {
  const spec = getObjectDef(shape)?.grammar;
  if (spec?.kind !== 'pillar') return null;
  const own = shape.metadata?.form;
  return (PILLAR_FORMS as readonly string[]).includes(own as string) ? (own as PillarForm) : pillarFormOf(spec);
}

/** The pillar's diameter (or side) read from its plan size in the given form. */
const diameterOf = (form: PillarForm, w: number) => (form === 'quarter' ? 2 * w : w);

/** Width and depth (mm) for a diameter in a form. */
export function pillarSize(form: PillarForm, diameter: number): { width: number; depth: number } {
  if (form === 'half') return { width: diameter, depth: Math.round(diameter / 2) };
  if (form === 'quarter') return { width: Math.round(diameter / 2), depth: Math.round(diameter / 2) };
  return { width: diameter, depth: diameter };
}

/** The updates that give a pillar a new form in one step, the diameter kept. Null when it already has it. */
export function pillarFormUpdates(shape: FloorMapShape, form: PillarForm): Partial<FloorMapShape> | null {
  const now = pillarFormOfShape(shape);
  const dims = objectDimensionsMM(shape);
  if (!now || !dims || now === form) return null;
  const size = pillarSize(form, diameterOf(now, dims.width));
  // The old half-round card becomes the card Pelare; the name follows when it was only the card's own.
  const def = getObjectDef(shape);
  const pillar = def && def.id !== PILLAR_ID ? getUnifiedObjectById(PILLAR_ID) : null;
  const retyped = pillar ? retypeUpdates(shape, pillar, shape.name && shape.name !== def?.name ? undefined : pillar.name) : null;
  const base = retyped ?? {};
  return {
    ...base,
    metadata: { ...shape.metadata, ...(retyped?.metadata ?? {}), form, customWidthMM: size.width, customDepthMM: size.depth },
  };
}

/** Words that point to a form, Swedish and English (domen 8 dec § 5: the search points to the form). */
const FORM_WORDS: [RegExp, PillarForm][] = [
  [/halvpelare|halvrund|pilaster|half/, 'half'],
  [/kvart|quarter/, 'quarter'],
  [/fyrkant|kantig|square/, 'square'],
];

/** The metadata a library search puts on a new pillar ("halvpelare" → Halvrund), or null. */
export function searchFormMetadata(defId: string, query: string): Record<string, unknown> | null {
  if (defId === ROD_ID) return rodSearchMetadata(query);
  if (defId !== PILLAR_ID) return null;
  const q = query.trim().toLowerCase();
  const hit = q ? FORM_WORDS.find(([re]) => re.test(q)) : undefined;
  if (!hit) return null;
  const def = getUnifiedObjectById(PILLAR_ID);
  if (!def) return null;
  const size = pillarSize(hit[1], def.dimensions.width);
  return { form: hit[1], customWidthMM: size.width, customDepthMM: size.depth };
}

/**
 * The card's behaviour with the pillar's form in: a half-round or quarter-round pillar has a flat side for the wall and
 * catches it like the old half-round card did; a round or square one stands free.
 */
export function defWithPillarWall<D extends UnifiedObjectDefinition | undefined>(shape: FloorMapShape, def: D): D {
  const form = def?.grammar?.kind === 'pillar' ? pillarFormOfShape(shape) : null;
  if (!def || !form) return def;
  const onWall = form === 'half' || form === 'quarter';
  if (def.wallBehavior.attachesToWall === onWall) return def;
  return { ...def, wallBehavior: { ...def.wallBehavior, attachesToWall: onWall, side: onWall ? 'interior' : 'none' } };
}
