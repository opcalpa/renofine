/**
 * "Typ": what the object is — an imported "Vitvara" becomes the dishwasher,
 * oven or fridge it is. Shared by Objektdetaljer and the panel for several:
 * a pick applies to all of them in one undo step, each keeping its own size
 * and place.
 *
 * Only the current sort's group shows (Kök for a cabinet); a search finds the rest, as the library's does (Carl 3 dec:
 * rätt mycket att se direkt här).
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { transaction } from '../editor/core/executor';
import { getObjectDef } from '../editor/objects/objectModel';
import { retypeChoices, retypeUpdates } from '../editor/objects/objectRetype';
import { searchScore } from '../objectLibrary/librarySearch';
import { Choice, Row } from './panelParts';

const FIXTURE_LABELS = ['wardrobe', 'bathtub', 'basin', 'toilet', 'appliance', 'kitchenUnit', 'object'];

interface Props {
  shapes: FloorMapShape[];
  disabled: boolean;
  open: boolean;
  onToggle: (id: string) => void;
}

export function ObjectTypeRow({ shapes, disabled, open, onToggle }: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const groups = shapes.length ? retypeChoices(shapes[0]) : [];
  // Every selected object must offer the same choices (all kitchen/bath, or all furniture).
  if (!groups.length || shapes.some((s) => retypeChoices(s)[0]?.group !== groups[0].group)) return null;

  const defs = shapes.map(getObjectDef);
  const ids = new Set(defs.map((d) => d?.id ?? ''));
  const current = ids.size === 1 ? [...ids][0] : null;
  const nameOf = (id: string) => {
    const def = groups.flatMap((g) => g.defs).find((d) => d.id === id);
    return def ? t(def.nameKey, def.name) : null;
  };
  const value = current ? nameOf(current) ?? t(defs[0]!.nameKey, defs[0]!.name) : t('multiDetails.mixed', 'blandat');

  /** A name nobody chose: empty, the type's own, or what the import called it. */
  const isDefaultName = (shape: FloorMapShape) => {
    const name = shape.name?.trim();
    if (!name) return true;
    const def = getObjectDef(shape);
    const defaults = [def?.name, def ? t(def.nameKey, def.name) : null, ...FIXTURE_LABELS.map((k) => t(`floormap.fixtures.${k}`))];
    return defaults.includes(name);
  };

  const pick = (defId: string) => {
    const next = groups.flatMap((g) => g.defs).find((d) => d.id === defId);
    if (!next) return;
    transaction(t('objectDetails.undoType', 'Byt typ'), () => {
      for (const s of shapes) {
        const fresh = useFloorMapStore.getState().shapes.find((x) => x.id === s.id);
        if (!fresh) continue;
        const updates = retypeUpdates(fresh, next, isDefaultName(fresh) ? t(next.nameKey, next.name) : undefined);
        if (updates) execute('shape.update', { id: s.id, updates });
      }
    });
  };

  // The current sort's group; a search looks through all of them.
  const home = groups.find((g) => g.defs.some((d) => d.id === current)) ?? groups[0];
  const q = query.trim();
  const shown = q
    ? groups
        .map((g) => ({ ...g, defs: g.defs.filter((d) => searchScore(d, q, { name: t(d.nameKey, d.name) }) > 0) }))
        .filter((g) => g.defs.length > 0)
    : [home];
  const many = groups.reduce((n, g) => n + g.defs.length, 0) > 12;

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
      {(many ? shown : groups).map((g) => (
        <Choice
          key={g.group}
          label={t(`objectLibrary.categories.${g.group}`, g.group)}
          options={g.defs.map((d) => ({ value: d.id, label: t(d.nameKey, d.name) }))}
          value={current}
          onPick={pick}
          disabled={disabled}
          testPrefix="object-type"
        />
      ))}
    </Row>
  );
}
