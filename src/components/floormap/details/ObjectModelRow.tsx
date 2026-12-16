/**
 * Modell and Rygg (Carl 16 dec): a family's models as pictures (Spotlight: Infälld · Utanpåliggande · Riktbar · Skena;
 * Stol: Stol · Barstol), and whether a chair or bar stool has a back. One pick is one undo step; size and place stay.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { getObjectDef } from '../editor/objects/objectModel';
import { objectSizeUpdates } from '../editor/objects/objectSize';
import { useFloorMapStore } from '../store';
import { getUnifiedObjectById } from '../objectLibrary/catalog';
import { familyOf } from '../objectLibrary/modelFamilies';
import { CHAIR_SEAT_MM } from '../objectLibrary/grammar/furnitureRules';
import { Choice, Row } from './panelParts';
import { ObjectTiles } from './ObjectTiles';
import { retypeShapes } from './ObjectTypeRow';

interface RowProps {
  shape: FloorMapShape;
  disabled: boolean;
  open: boolean;
  onToggle: (id: string) => void;
}

export function ObjectModelRow({ shape, disabled, open, onToggle }: RowProps) {
  const { t } = useTranslation();
  const def = getObjectDef(shape);
  const family = familyOf(def?.id);
  if (!def || !family) return null;
  const models = family.models.flatMap((m) => {
    const d = getUnifiedObjectById(m.defId);
    return d ? [{ def: d, label: t(m.labelKey, m.label) }] : [];
  });
  const current = models.find((m) => m.def.id === def.id);
  return (
    <Row id="object-model" label={t('objectDetails.model', 'Modell')} value={current?.label ?? t(def.nameKey, def.name)} open={open} onToggle={onToggle}>
      <ObjectTiles
        tiles={models}
        value={def.id}
        view="elevation"
        onPick={(id) => {
          const next = getUnifiedObjectById(id);
          if (next) retypeShapes([shape], next, t, t('objectDetails.undoModel', 'Byt modell'));
        }}
        disabled={disabled}
        testPrefix="object-model"
        label={t('objectDetails.model', 'Modell')}
      />
    </Row>
  );
}

type Back = 'with' | 'none';

export function ChairBackRow({ shape, disabled, open, onToggle }: RowProps) {
  const { t } = useTranslation();
  const def = getObjectDef(shape);
  const spec = def?.grammar;
  if (!def || spec?.kind !== 'chair') return null;
  const back: Back = shape.metadata?.chairBack === 'none' ? 'none' : 'with';
  const label = (b: Back) => t(`objectDetails.chairBack.${b}`, { with: 'Med', none: 'Utan' }[b]);
  const pick = (b: Back) => {
    // Without a back the thing is as high as its seat; with one it takes the card's height again.
    const height = b === 'none' ? spec.seatMM ?? CHAIR_SEAT_MM : def.dimensions.height;
    const sized = objectSizeUpdates(shape, { height }, useFloorMapStore.getState().shapes);
    const metadata = { ...shape.metadata, ...sized?.metadata, chairBack: b === 'none' ? 'none' : undefined };
    execute('shape.update', { id: shape.id, updates: { ...sized, metadata } });
  };
  return (
    <Row id="chair-back" label={t('objectDetails.chairBackLabel', 'Rygg')} value={label(back)} open={open} onToggle={onToggle}>
      <Choice
        label={t('objectDetails.chairBackLabel', 'Rygg')}
        options={(['with', 'none'] as Back[]).map((b) => ({ value: b, label: label(b) }))}
        value={back}
        onPick={pick}
        disabled={disabled}
        testPrefix="chair-back"
      />
    </Row>
  );
}
