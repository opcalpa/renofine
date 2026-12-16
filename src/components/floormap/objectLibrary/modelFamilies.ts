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
  defId: string;
  label: string;
  labelKey: string;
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
      { defId: 'downlight', label: 'Infälld', labelKey: 'objects.models.recessed' },
      { defId: 'surface_spot', label: 'Utanpåliggande', labelKey: 'objects.models.surface' },
      { defId: 'spotlight', label: 'Riktbar', labelKey: 'objects.models.directional' },
      { defId: 'spot_track', label: 'Skena', labelKey: 'objects.models.track' },
    ],
  },
  {
    id: 'chair',
    name: 'Stol',
    nameKey: 'objects.families.chair',
    models: [
      { defId: 'furniture_chair', label: 'Stol', labelKey: 'objects.models.chair' },
      { defId: 'furniture_bar_stool', label: 'Barstol', labelKey: 'objects.models.barStool' },
    ],
  },
];

const BY_DEF = new Map(MODEL_FAMILIES.flatMap((f) => f.models.map((m) => [m.defId, f] as const)));

export const familyOf = (defId: string | null | undefined): ModelFamily | null => (defId ? BY_DEF.get(defId) ?? null : null);

/** The card a family shows as on a shelf: its first model. Anything outside a family is its own card. */
export const shelfDefId = (defId: string): string => familyOf(defId)?.models[0].defId ?? defId;

/** Whether the definition is a card when browsing (a family's other models are found by searching). */
export const isShelfCard = (def: UnifiedObjectDefinition): boolean => shelfDefId(def.id) === def.id;

/** A shelf card's name: the family's for its first model, else the definition's own. */
export function shelfName(def: UnifiedObjectDefinition, t: (key: string, fallback: string) => string): string {
  const family = familyOf(def.id);
  return family && family.models[0].defId === def.id ? t(family.nameKey, family.name) : t(def.nameKey, def.name);
}
