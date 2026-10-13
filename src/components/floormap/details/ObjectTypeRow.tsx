/**
 * "Typ": what the object is — an imported "Vitvara" becomes the dishwasher,
 * oven or fridge it is. Shared by Objektdetaljer and the panel for several:
 * a pick applies to all of them in one undo step, each keeping its own size
 * and place.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { transaction } from '../editor/core/executor';
import { getObjectDef } from '../editor/objects/objectModel';
import { retypeChoices, retypeUpdates } from '../editor/objects/objectRetype';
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

  return (
    <Row id="object-type" label={t('objectDetails.type', 'Typ')} value={value} unset={!current} open={open} onToggle={onToggle}>
      <p className="text-[11px] text-gray-500">
        {t('objectDetails.typeHint', 'Det här är en … Storlek och plats behålls, höjden blir typens.')}
      </p>
      {groups.map((g) => (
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
