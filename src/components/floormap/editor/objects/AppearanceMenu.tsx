/**
 * "Utseende" first in the menu at the click (En meny, tre vyer, canvas 2 dec; Carl: "fixa"): the colours already in
 * the project and the common ones, a box's material and a cabinet's front, without opening Detaljer. The same
 * functions as Detaljer (utils/objectLook), so a kitchen front's colour follows to the other fronts here too.
 * More (codes, makes, handles) stays in Detaljer: "Fler kulörer och val" opens it.
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { transaction } from '../core/executor';
import { execute } from '../core/commands';
import { getObjectDef, objectColor, objectGrammarContext } from './objectModel';
import { objectSize } from './objectSize';
import { keepsDoors } from './cabinetDefaults';
import { applyObjectMaterial, applyObjectPaint, objectPaint } from '../../utils/objectLook';
import { projectPaints } from '../../utils/projectPaints';
import { PAINT_PALETTES } from '../../utils/paintPalettes';
import { BOX_MATERIALS, CABINET_FRONTS } from '../../objectLibrary/grammar/types';
import { cabinetFront, frontIsChoice } from '../../objectLibrary/grammar/rules';
import { paintLabel, paintSpecOf } from '@/lib/paintColour';
import { cn } from '@/lib/utils';

const CHIPS = 8;

interface Props {
  selected: FloorMapShape[];
  /** Opens Detaljer, where the rest of the look is. The menu stays open on a pick, so colours can be tried. */
  onMore: () => void;
}

export function AppearanceMenu({ selected, onMore }: Props) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const objects = selected.filter((s) => !!getObjectDef(s));
  const swatches = useMemo(() => {
    const own = projectPaints(shapes, 4).map((p) => ({ hex: p.hex ?? null, spec: paintSpecOf(p), name: paintLabel(p) ?? '', own: true }));
    const common = PAINT_PALETTES[0].chips
      .filter((c) => !own.some((o) => o.hex?.toLowerCase() === c.hex.toLowerCase()))
      .map((c) => ({ hex: c.hex, spec: null, name: t(c.labelKey, c.fallback), own: false }));
    return [...own, ...common].slice(0, CHIPS);
  }, [shapes, t]);
  if (!objects.length || objects.length !== selected.length) return null;

  const boxes = objects.every((s) => getObjectDef(s)?.grammar?.kind === 'box');
  const material = boxes ? common(objects.map((s) => (objectGrammarContext(s).material as string | undefined) ?? 'board')) : null;
  const one = objects.length === 1 ? objects[0] : null;
  const def = one ? getObjectDef(one) : null;
  const size = one ? objectSize(one) : null;
  const look = one ? { ...objectGrammarContext(one), keepsDoors: keepsDoors(one, shapes) } : null;
  const dims = { w: size?.width ?? 0, d: size?.height ?? 0 };
  const frontChoice = !!(one && look && frontIsChoice(def?.grammar, dims, look) && !look.frontRows);
  const front = frontChoice && look ? cabinetFront(def?.grammar, dims, look) : null;
  const colour = common(objects.map((s) => objectColor(s)?.toLowerCase() ?? null));

  const paint = (hex: string | null, spec: ReturnType<typeof paintSpecOf> | null) => {
    transaction(t('siblings.paintLabel', 'Kulör'), () => {
      // A swatch keeps the code an object carries, as Detaljer's swatches do; a project colour brings its own.
      for (const s of objects) applyObjectPaint(useFloorMapStore.getState().shapes.find((x) => x.id === s.id) ?? s, hex, spec ?? objectPaint(s), t);
    });
  };

  return (
    <div className="px-1 pb-1.5 pt-0.5" data-testid="appearance-menu">
      <p className="px-1 pb-1 text-[11px] text-gray-500">{t('floormap.appearance.title', 'Utseende')}</p>
      <div className="flex flex-wrap gap-1.5 px-1">
        {swatches.map((c) => (
          <button
            key={`${c.hex}|${c.name}`}
            type="button"
            title={c.name}
            aria-label={c.name}
            aria-pressed={!!c.hex && colour === c.hex.toLowerCase()}
            data-testid="appearance-swatch"
            // The project's own colours are named by the user, in their language.
            data-user-named={c.own ? 'true' : undefined}
            onClick={() => paint(c.hex, c.spec)}
            className={cn('h-6 w-6 rounded-full border border-black/15 transition-transform hover:scale-110', c.hex && colour === c.hex.toLowerCase() && 'ring-2 ring-primary ring-offset-1')}
            style={{ backgroundColor: c.hex ?? '#f3f4f6' }}
          />
        ))}
      </div>
      {boxes && (
        <div className="mt-2 flex flex-wrap gap-1 px-1" data-testid="appearance-materials">
          {BOX_MATERIALS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={material === m}
              data-testid={`appearance-material-${m}`}
              onClick={() => {
                transaction(t('objectDetails.material', 'Material'), () => {
                  for (const s of objects) applyObjectMaterial(useFloorMapStore.getState().shapes.find((x) => x.id === s.id) ?? s, m);
                });
              }}
              className={cn('h-6 rounded-full border px-2 text-[11px] text-gray-700 hover:bg-gray-50', material === m && 'border-primary bg-primary/5 text-primary')}
            >
              {t(`objectDetails.materials.${m}`, m)}
            </button>
          ))}
        </div>
      )}
      {frontChoice && one && (
        <div className="mt-2 flex flex-wrap gap-1 px-1" data-testid="appearance-fronts">
          {CABINET_FRONTS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={front === f}
              data-testid={`appearance-front-${f}`}
              onClick={() => {
                execute('shape.update', { id: one.id, updates: { metadata: { ...one.metadata, front: f } } });
              }}
              className={cn('h-6 rounded-full border px-2 text-[11px] text-gray-700 hover:bg-gray-50', front === f && 'border-primary bg-primary/5 text-primary')}
            >
              {t(`objectDetails.fronts.${f}`, f)}
            </button>
          ))}
        </div>
      )}
      <button type="button" onClick={onMore} data-testid="appearance-more" className="mt-1.5 px-1 text-[11px] text-gray-500 underline-offset-2 hover:underline">
        {t('floormap.appearance.more', 'Fler kulörer, koder och val (Detaljer)')}
      </button>
    </div>
  );
}

function common<T>(values: T[]): T | null {
  return values.length && values.every((v) => v === values[0]) ? values[0] : null;
}
