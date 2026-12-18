/**
 * Modell (Carl 16 dec: "Spotlights ... en produktgrupp/Typ och sedan kan man välja Modell som kan vara Skena, Downlight,
 * Puck", "Barstol vara en modell"). A family is one sort with several models: one card on the library's shelf and one
 * tile under Typ, and the row Modell switches between them on the thing. Each model stays its own definition, so what
 * is already drawn keeps its id, and the search still finds a model by its own words ("downlight", "barstol").
 *
 * One list, read by the library, Typ and Modell. A model is a family member only when its drawing or its grips differ;
 * a variant that only changes a look is a row on the thing (Form, Ben, Rygg).
 */
import type { UnifiedObjectDefinition } from './types';

export interface ObjectModel {
  /** Unique across all families: two models may share a definition (Riktbar and Puck are both the Spot). */
  id: string;
  defId: string;
  label: string;
  labelKey: string;
  /** What picking it writes on the thing besides the sort (a puck's three spots); `undefined` values clear a key. */
  preset?: Record<string, unknown>;
  /** Its own plan size when picked, mm (a puck's plate is wider than one spot). */
  sizeMM?: { width: number; depth: number };
  /** Its own height when picked, mm (a palm stands taller than a snake plant). */
  heightMM?: number;
  /** For models sharing a definition: whether the thing's metadata is this model. */
  is?: (metadata: Record<string, unknown>) => boolean;
  /** Words that put out this model from the library's search ("puck"). */
  words?: string[];
}

export interface ModelFamily {
  id: string;
  name: string;
  nameKey: string;
  /** The first is the default: what the family's card puts out. */
  models: ObjectModel[];
}

export const MODEL_FAMILIES: ModelFamily[] = [
  {
    id: 'spotlight',
    name: 'Spotlight',
    nameKey: 'objects.families.spotlight',
    models: [
      { id: 'recessed', defId: 'downlight', label: 'Infälld', labelKey: 'objects.models.recessed', preset: { spots: undefined } },
      { id: 'surface', defId: 'surface_spot', label: 'Utanpåliggande', labelKey: 'objects.models.surface', preset: { spots: undefined } },
      { id: 'directional', defId: 'spotlight', label: 'Riktbar', labelKey: 'objects.models.directional', preset: { spots: undefined }, is: (m) => !isPuck(m) },
      // Carl 16 dec: "rund puck där det ofta sitter 3st vridbara spottar". The Spot with more than one head is drawn as one.
      {
        id: 'puck',
        defId: 'spotlight',
        label: 'Puck',
        labelKey: 'objects.models.puck',
        preset: { spots: 3 },
        sizeMM: { width: 240, depth: 240 },
        is: (m) => isPuck(m),
        words: ['puck', 'puckar', 'puckspot', 'trippelspot'],
      },
      // A track counts its spots from its length again: a puck's three are not the track's.
      { id: 'track', defId: 'spot_track', label: 'Skena', labelKey: 'objects.models.track', preset: { spots: undefined } },
    ],
  },
  {
    // Carl 16 dec: "dom vanligast återkommande ... gröna växter, vi kan inspireras av Ikeas storsäljare". Species, no brand.
    id: 'plant',
    name: 'Krukväxt',
    nameKey: 'objects.families.plant',
    models: (
      [
        ['monstera', 'Monstera', 800, 1100, ['monstera', 'hålväxt']],
        ['ficus', 'Fikus', 600, 1500, ['fikus', 'ficus', 'fiolfikus', 'gummiträd']],
        ['snake', 'Svärmors\u00adtunga', 350, 700, ['svärmorstunga', 'sansevieria']],
        ['palm', 'Palm', 900, 1600, ['palm', 'kentia', 'areka']],
        ['zz', 'Zamiokulkas', 500, 700, ['zamiokulkas', 'zz']],
        ['olive', 'Olivträd', 600, 1400, ['olivträd', 'oliv']],
      ] as const
    ).map(([kind, label, across, height, words]) => ({
      id: `plant-${kind}`,
      defId: 'decor_plant',
      label,
      labelKey: `objects.models.plant.${kind}`,
      preset: { plant: kind },
      sizeMM: { width: across, depth: across },
      heightMM: height,
      is: (m: Record<string, unknown>) => (m.plant ?? 'monstera') === kind,
      words: [...words],
    })),
  },
  // Carl 17 dec: "så få objekt som möjligt ... Soffa och så får man ändra den till 2 eller 3 sits". Each model brings
  // its own size, since a corner sofa or a hat shelf is not the footprint of the model it was before.
  {
    id: 'sofa',
    name: 'Soffa',
    nameKey: 'objects.families.sofa',
    models: [
      { id: 'sofa3', defId: 'furniture_sofa_3', label: '3-sits', labelKey: 'objects.models.sofa3', preset: { sofa: undefined }, sizeMM: { width: 2100, depth: 900 }, heightMM: 850 },
      { id: 'sofa2', defId: 'furniture_sofa_2', label: '2-sits', labelKey: 'objects.models.sofa2', preset: { sofa: undefined }, sizeMM: { width: 1600, depth: 900 }, heightMM: 850 },
      { id: 'sofaCorner', defId: 'furniture_sofa_corner', label: 'Hörnsoffa', labelKey: 'objects.models.sofaCorner', sizeMM: { width: 2700, depth: 2300 }, heightMM: 850 },
    ],
  },
  {
    // Carl 17 dec: "hatthylla ... kroklister". Where coats hang: on the wall low, on the wall high, or on the floor.
    id: 'coatRack',
    name: 'Klädhängare',
    nameKey: 'objects.families.coatRack',
    models: [
      { id: 'hatShelf', defId: 'furniture_hat_shelf', label: 'Hatthylla', labelKey: 'objects.models.hatShelf', sizeMM: { width: 900, depth: 320 }, heightMM: 300 },
      { id: 'hookRail', defId: 'furniture_hook_rail', label: 'Kroklist', labelKey: 'objects.models.hookRail', preset: { under: undefined }, sizeMM: { width: 800, depth: 80 }, heightMM: 120 },
      { id: 'coatStand', defId: 'furniture_coat_stand', label: 'Klädställ', labelKey: 'objects.models.coatStand', preset: { under: undefined }, sizeMM: { width: 450, depth: 450 }, heightMM: 1750 },
      { id: 'hallStand', defId: 'furniture_hall_stand', label: 'Hallställ', labelKey: 'objects.models.hallStand', preset: { under: undefined }, sizeMM: { width: 1000, depth: 400 }, heightMM: 1900 },
    ],
  },
  {
    id: 'shoeRack',
    name: 'Skohylla',
    nameKey: 'objects.families.shoeRack',
    models: [
      { id: 'shoeOpen', defId: 'furniture_shoe_rack', label: 'Öppen', labelKey: 'objects.models.shoeOpen', sizeMM: { width: 800, depth: 320 }, heightMM: 500 },
      { id: 'shoeCabinet', defId: 'furniture_shoe_cabinet', label: 'Skoskåp', labelKey: 'objects.models.shoeCabinet', sizeMM: { width: 600, depth: 240 }, heightMM: 1100 },
    ],
  },
  {
    // Carl 17 dec: "hellre en spegel som man kan ändra modell på ... Helkropp".
    id: 'mirror',
    name: 'Spegel',
    nameKey: 'objects.families.mirror',
    models: [
      { id: 'mirrorWall', defId: 'plumbing_mirror', label: 'Vägg', labelKey: 'objects.models.mirrorWall', sizeMM: { width: 600, depth: 30 }, heightMM: 800 },
      { id: 'mirrorFull', defId: 'plumbing_mirror_full', label: 'Helfigur', labelKey: 'objects.models.mirrorFull', sizeMM: { width: 500, depth: 30 }, heightMM: 1600 },
      { id: 'mirrorLit', defId: 'plumbing_mirror_lit', label: 'Med belysning', labelKey: 'objects.models.mirrorLit', sizeMM: { width: 800, depth: 40 }, heightMM: 700 },
    ],
  },
  {
    id: 'chair',
    name: 'Stol',
    nameKey: 'objects.families.chair',
    models: [
      { id: 'chair', defId: 'furniture_chair', label: 'Stol', labelKey: 'objects.models.chair' },
      { id: 'barStool', defId: 'furniture_bar_stool', label: 'Barstol', labelKey: 'objects.models.barStool' },
    ],
  },
];

function isPuck(metadata: Record<string, unknown>): boolean {
  return typeof metadata.spots === 'number' && metadata.spots > 1;
}

const BY_DEF = new Map(MODEL_FAMILIES.flatMap((f) => f.models.map((m) => [m.defId, f] as const)));

export const familyOf = (defId: string | null | undefined): ModelFamily | null => (defId ? BY_DEF.get(defId) ?? null : null);

/** The card a family shows as on a shelf: its first model. Anything outside a family is its own card. */
export const shelfDefId = (defId: string): string => familyOf(defId)?.models[0].defId ?? defId;

/** Whether the definition is a card when browsing (a family's other models are found by searching). */
export const isShelfCard = (def: UnifiedObjectDefinition): boolean => shelfDefId(def.id) === def.id;

/** The model a thing is: its definition, and for a shared one what its metadata says. */
export function modelOf(defId: string | null | undefined, metadata: Record<string, unknown> = {}): ObjectModel | null {
  const family = familyOf(defId);
  return family?.models.find((m) => m.defId === defId && (!m.is || m.is(metadata))) ?? null;
}

/** The model a library search names by its own word ("puck"), put out with the card; three letters at least. */
export function searchedModel(defId: string, query: string): ObjectModel | null {
  const q = query.trim().toLowerCase();
  if (q.length < 3) return null;
  return familyOf(defId)?.models.find((m) => m.defId === defId && m.words?.some((w) => w.startsWith(q) || q.startsWith(w))) ?? null;
}

/** A shelf card's name: the family's for its first model, else the definition's own. */
export function shelfName(def: UnifiedObjectDefinition, t: (key: string, fallback: string) => string): string {
  const family = familyOf(def.id);
  return family && family.models[0].defId === def.id ? t(family.nameKey, family.name) : t(def.nameKey, def.name);
}
