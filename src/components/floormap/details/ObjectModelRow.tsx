/**
 * Modell and Rygg (Carl 16 dec): a family's models as pictures (Spotlight: Infälld · Utanpåliggande · Riktbar · Puck · Skena;
 * Stol: Stol · Barstol), and whether a chair or bar stool has a back. One pick is one undo step; size and place stay.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { getObjectDef } from '../editor/objects/objectModel';
import { objectSizeUpdates } from '../editor/objects/objectSize';
import { useFloorMapStore } from '../store';
import { getUnifiedObjectById } from '../objectLibrary/catalog';
import { familyOf, modelOf } from '../objectLibrary/modelFamilies';
import { CHAIR_SEAT_MM } from '../objectLibrary/grammar/furnitureRules';
import type { GrammarContext } from '../objectLibrary/grammar';
import { BENCH_UNDERS, HAT_SHELF_UNDERS, type PlantKind } from '../objectLibrary/grammar/types';
import { Choice, Row } from './panelParts';
import { ObjectTiles } from './ObjectTiles';
import { isDefaultName } from './ObjectTypeRow';
import { transaction } from '../editor/core/executor';
import { retypeUpdates } from '../editor/objects/objectRetype';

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
  const metadata = (shape.metadata ?? {}) as Record<string, unknown>;
  const current = modelOf(def.id, metadata);
  const tiles = family.models.flatMap((m) => {
    const d = getUnifiedObjectById(m.defId);
    if (!d) return [];
    return [{ id: m.id, def: d, label: t(m.labelKey, m.label), sizeMM: m.sizeMM, heightMM: m.heightMM, ctx: ctxOfPreset(m.preset) }];
  });

  const pick = (id: string) => {
    const model = family.models.find((m) => m.id === id);
    const next = model && getUnifiedObjectById(model.defId);
    if (!model || !next) return;
    transaction(t('objectDetails.undoModel', 'Byt modell'), () => {
      const shapes = useFloorMapStore.getState().shapes;
      const fresh = shapes.find((x) => x.id === shape.id);
      if (!fresh) return;
      // The sort first (when it changes), then the model's own: its preset and its plan size.
      const retyped = next.id === def.id ? null : retypeUpdates(fresh, next, isDefaultName(fresh, t) ? t(next.nameKey, next.name) : undefined);
      const base = { ...fresh, ...retyped, metadata: { ...fresh.metadata, ...retyped?.metadata, ...model.preset } } as FloorMapShape;
      const sized = model.sizeMM ? objectSizeUpdates(base, { width: model.sizeMM.width, depth: model.sizeMM.depth, ...(model.heightMM ? { height: model.heightMM } : {}) }, shapes) : null;
      const leaving = current?.sizeMM && !model.sizeMM && next.id === def.id ? objectSizeUpdates(base, { width: def.dimensions.width, depth: def.dimensions.depth }, shapes) : null;
      const resized = sized ?? leaving;
      execute('shape.update', { id: shape.id, updates: { ...retyped, ...resized, metadata: { ...base.metadata, ...resized?.metadata } } });
    });
  };

  return (
    <Row id="object-model" label={t('objectDetails.model', 'Modell')} value={current ? t(current.labelKey, current.label) : t(def.nameKey, def.name)} open={open} onToggle={onToggle}>
      <ObjectTiles
        tiles={tiles}
        value={current?.id ?? null}
        view="elevation"
        onPick={pick}
        disabled={disabled}
        testPrefix="object-model"
        label={t('objectDetails.model', 'Modell')}
      />
    </Row>
  );
}

/** What a model's preset changes in how it is drawn: a puck's spots, a plant's species. */
function ctxOfPreset(preset?: Record<string, unknown>): Partial<GrammarContext> | undefined {
  if (!preset) return undefined;
  const ctx: Partial<GrammarContext> = {};
  if (typeof preset.spots === 'number') ctx.spots = preset.spots;
  if (typeof preset.plant === 'string') ctx.plant = preset.plant as PlantKind;
  return Object.keys(ctx).length ? ctx : undefined;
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

/**
 * Under (Carl 17 dec: "sittbänk med skohylla under", "hängrör för galgar"): what is under a bench's seat (Tom · Skohylla ·
 * Lådor) or under a hat shelf (Galgstång · Krokar · Inget). The size stays; one pick is one undo step.
 */
export function ObjectUnderRow({ shape, disabled, open, onToggle }: RowProps) {
  const { t } = useTranslation();
  const spec = getObjectDef(shape)?.grammar;
  const options: readonly string[] | null =
    spec?.kind === 'bench' ? BENCH_UNDERS : spec?.kind === 'coatRack' && spec.form === 'hatShelf' ? HAT_SHELF_UNDERS : null;
  if (!options) return null;
  const fallback = options[0];
  const own = shape.metadata?.under as string | undefined;
  const value = own && options.includes(own) ? own : fallback;
  // A bench with nothing under it is Tom, a hat shelf with nothing under it Inget.
  const key = (u: string) => (u === 'none' && spec?.kind === 'bench' ? 'empty' : u);
  const label = (u: string) => t(`objectDetails.under.${key(u)}`, { empty: 'Tom', none: 'Inget', shoes: 'Skohylla', drawers: 'Lådor', rail: 'Galgstång', hooks: 'Krokar' }[key(u)] ?? u);
  return (
    <Row id="object-under" label={t('objectDetails.underLabel', 'Under')} value={label(value)} open={open} onToggle={onToggle}>
      <Choice
        label={t('objectDetails.underLabel', 'Under')}
        options={options.map((u) => ({ value: u, label: label(u) }))}
        value={value}
        onPick={(u) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, under: u === fallback ? undefined : u } } })}
        disabled={disabled}
        testPrefix="object-under"
      />
    </Row>
  );
}
