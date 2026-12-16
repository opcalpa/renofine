/**
 * "Typ": what the object is — an imported "Vitvara" becomes the dishwasher,
 * oven or fridge it is. Shared by Objektdetaljer and the panel for several:
 * a pick applies to all of them in one undo step, each keeping its own size
 * and place.
 *
 * Only the current sort's group shows (Kök for a cabinet); a search finds the rest, as the library's does (Carl 3 dec:
 * rätt mycket att se direkt här). Each sort is the library's card, a picture over a name (Carl 16 dec: "mer browser och
 * search friendly"), and a family (Spotlight, Stol) is one card; its models are the row Modell (ObjectModelRow).
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { transaction } from '../editor/core/executor';
import { getObjectDef } from '../editor/objects/objectModel';
import { retypeChoices, retypeUpdates } from '../editor/objects/objectRetype';
import { searchScore } from '../objectLibrary/librarySearch';
import { Row } from './panelParts';
import { ObjectTiles } from './ObjectTiles';
import { onShelves } from '../objectLibrary/furnitureShelves';
import { getUnifiedObjectById } from '../objectLibrary/catalog';
import { ObjectPreview } from '../objectLibrary/ObjectLibraryPanel';
import { isShelfCard, shelfDefId, shelfName } from '../objectLibrary/modelFamilies';
import type { UnifiedObjectDefinition } from '../objectLibrary/types';

const FIXTURE_LABELS = ['wardrobe', 'bathtub', 'basin', 'toilet', 'appliance', 'kitchenUnit', 'object'];

interface Props {
  shapes: FloorMapShape[];
  disabled: boolean;
  open: boolean;
  onToggle: (id: string) => void;
}

/** A name nobody chose: empty, the type's own, or what the import called it. */
export function isDefaultName(shape: FloorMapShape, t: TFunction): boolean {
  const name = shape.name?.trim();
  if (!name) return true;
  const def = getObjectDef(shape);
  const defaults = [def?.name, def ? t(def.nameKey, def.name) : null, ...FIXTURE_LABELS.map((k) => t(`floormap.fixtures.${k}`))];
  return defaults.includes(name);
}

/** Turn every shape into `next` in one undo step, each keeping its size and place; a default name follows the sort. */
export function retypeShapes(shapes: FloorMapShape[], next: UnifiedObjectDefinition, t: TFunction, undoLabel: string): void {
  transaction(undoLabel, () => {
    for (const s of shapes) {
      const fresh = useFloorMapStore.getState().shapes.find((x) => x.id === s.id);
      if (!fresh) continue;
      const updates = retypeUpdates(fresh, next, isDefaultName(fresh, t) ? t(next.nameKey, next.name) : undefined);
      if (updates) execute('shape.update', { id: s.id, updates });
    }
  });
}

export function ObjectTypeRow({ shapes, disabled, open, onToggle }: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const groups = shapes.length ? retypeChoices(shapes[0]) : [];
  // Every selected object must offer the same choices (all kitchen/bath, or all furniture).
  if (!groups.length || shapes.some((s) => retypeChoices(s)[0]?.group !== groups[0].group)) return null;

  const all = groups.flatMap((g) => g.defs);
  const defs = shapes.map(getObjectDef);
  const ids = new Set(defs.map((d) => d?.id ?? ''));
  const current = ids.size === 1 ? [...ids][0] : null;
  // A model shows as its family's card: a Barstol is under Stol, its model in the row below.
  const shelf = current ? shelfDefId(current) : null;
  const shelfDef = shelf ? all.find((d) => d.id === shelf) : undefined;
  const value = current
    ? shelfDef ? shelfName(shelfDef, t) : t(defs[0]!.nameKey, defs[0]!.name)
    : t('multiDetails.mixed', 'blandat');

  const pick = (defId: string) => {
    const next = all.find((d) => d.id === defId);
    if (next) retypeShapes(shapes, next, t, t('objectDetails.undoType', 'Byt typ'));
  };

  // Browsing: the current sort's group, a family as one card. A search looks through all groups and finds each model.
  const home = groups.find((g) => g.defs.some((d) => d.id === current)) ?? groups[0];
  const q = query.trim();
  const shown = q
    ? groups
        .map((g) => ({ ...g, defs: g.defs.filter((d) => searchScore(d, q, { name: t(d.nameKey, d.name) }) > 0) }))
        .filter((g) => g.defs.length > 0)
    : (all.length > 12 ? [home] : groups).map((g) => ({ ...g, defs: g.defs.filter(isShelfCard) }));
  const many = all.length > 12;

  return (
    <Row id="object-type" label={t('objectDetails.type', 'Typ')} value={value} unset={!current} open={open} onToggle={onToggle}
      hint={t('objectDetails.typeHint', 'Det här är en … Storlek och plats behålls, höjden blir typens.')}
    >
      {many && !disabled && (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          placeholder={t('objectDetails.typeSearch', 'Sök annan sort, t.ex. diskmaskin')}
          data-testid="object-type-search"
          className="mb-2 h-8 w-full rounded-md border border-gray-200 px-2 text-xs placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-primary"
        />
      )}
      {q && shown.length === 0 && (
        <p className="text-[11px] text-gray-500" data-testid="object-type-none">{t('objectDetails.typeNone', 'Ingen sort heter så')}</p>
      )}
      <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1" data-testid="object-type-tiles">
        {shown.map((g) => (
          <div key={g.group}>
            {shown.length > 1 && <p className="mb-1 text-[11px] text-gray-500">{t(`objectLibrary.categories.${g.group}`, g.group)}</p>}
            {(g.group === 'furniture' && !q ? onShelves(g.defs) : [{ shelf: null, defs: g.defs }]).map(({ shelf: section, defs: inSection }) => (
              <div key={section?.id ?? 'all'} className={section ? 'mb-2' : undefined}>
                {section && (
                  <p className="mb-1 flex items-center gap-1.5 text-[11px] text-gray-500">
                    {section.iconDefId && getUnifiedObjectById(section.iconDefId) && (
                      <span className="h-5 w-7 shrink-0">
                        <ObjectPreview definition={getUnifiedObjectById(section.iconDefId)!} viewMode="elevation" isSelected={false} />
                      </span>
                    )}
                    {t(section.nameKey, section.name)}
                  </p>
                )}
                <ObjectTiles
                  tiles={inSection.map((d) => ({ id: d.id, def: d, label: q ? t(d.nameKey, d.name) : shelfName(d, t) }))}
                  value={q ? current : shelf}
                  onPick={pick}
                  disabled={disabled}
                  testPrefix="object-type"
                  label={t('objectDetails.type', 'Typ')}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Row>
  );
}
