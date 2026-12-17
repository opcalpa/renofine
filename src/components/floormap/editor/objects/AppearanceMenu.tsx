/**
 * "Utseende" first in the menu at the click (En meny, tre vyer, canvas 2 dec; Carl: "fixa"): the colours already in
 * the project and the common ones, a box's material and a cabinet's front, without opening Detaljer. The same
 * functions as Detaljer (utils/objectLook), so a kitchen front's colour follows to the other fronts here too.
 * More (codes, makes, handles) stays in Detaljer: the last chip, "⋯", opens it.
 */
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { transaction } from '../core/executor';
import { getObjectDef, objectColor, objectGrammarContext } from './objectModel';
import { applyObjectMaterial, applyObjectPaint, objectPaint } from '../../utils/objectLook';
import { BOX_MATERIALS } from '../../objectLibrary/grammar/types';
import type { PaintSpec } from '@/lib/paintColour';
import { PaintSwatches } from './PaintSwatches';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { copyLook, lookAlikes, pasteLook, useLookClipboard } from '../../utils/lookClipboard';
import { shownObjectName } from './objectName';
import { FrontPictures } from '../../details/ObjectFrontRow';
import { frontOf, pickFront } from '../../details/frontOf';

interface Props {
  selected: FloorMapShape[];
  /** Opens Detaljer, where the rest of the look is. The menu stays open on a pick, so colours can be tried. */
  onMore: () => void;
}

export function AppearanceMenu({ selected, onMore }: Props) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const copied = useLookClipboard((s) => s.look);
  const objects = selected.filter((s) => !!getObjectDef(s));
  if (!objects.length || objects.length !== selected.length) return null;

  const boxes = objects.every((s) => getObjectDef(s)?.grammar?.kind === 'box');
  const material = boxes ? common(objects.map((s) => (objectGrammarContext(s).material as string | undefined) ?? 'board')) : null;
  // The front's pictures when every object is the same sort (dom 7 dec), as in Detaljer.
  const fronts = objects.map((s) => frontOf(s, shapes));
  const frontSort = common(fronts.map((f) => f?.sort ?? null));
  const front = frontSort ? common(fronts.map((f) => f?.preset ?? null)) : null;
  const copiedFrom = copied ? shapes.find((s) => s.id === copied.fromId) : null;
  const one = objects.length === 1 ? objects[0] : null;
  const alikes = one ? lookAlikes(one, shapes) : [];
  const nameOf = (s: FloorMapShape) => shownObjectName(s.name, getObjectDef(s), t, s);
  const lookLabel = t('lookCopy.undo', 'Utseende');
  const colour = common(objects.map((s) => objectColor(s)?.toLowerCase() ?? null));

  const paint = (hex: string | null, spec: PaintSpec | null) => {
    transaction(t('siblings.paintLabel', 'Kulör'), () => {
      // A swatch keeps the code an object carries, as Detaljer's swatches do; a project colour brings its own.
      for (const s of objects) applyObjectPaint(useFloorMapStore.getState().shapes.find((x) => x.id === s.id) ?? s, hex, spec ?? objectPaint(s), t);
    });
  };

  return (
    <div className="px-1 pb-1.5 pt-0.5" data-testid="appearance-menu">
      <PaintSwatches current={colour} onPick={paint} onMore={onMore} />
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
      {frontSort && fronts[0] && (
        <div className="mt-2 px-1" data-testid="appearance-fronts">
          <FrontPictures
            f={fronts[0]}
            current={front}
            onPick={(p) => pickFront(objects.map((o) => o.id), p, t('objectDetails.front', 'Front'))}
            testPrefix="appearance-front"
            compact
          />
        </div>
      )}
      {/* Kopiera utseende (Carl 7 dec): pick the look up here, lay it on others, or on all alike in the room. */}
      <div className="mt-2 flex flex-col items-start gap-0.5 border-t border-gray-100 px-1 pt-1.5" data-testid="appearance-copy-look">
        {one && (
          <button
            type="button"
            data-testid="appearance-copy-look-copy"
            className="rounded px-1 py-0.5 text-[11px] text-gray-700 hover:bg-gray-50"
            onClick={() => {
              copyLook(one, shapes);
              toast.success(t('lookCopy.copied', 'Utseendet är kopierat. Markera det som ska se likadant ut och välj Klistra in utseendet.'));
            }}
          >
            {t('lookCopy.copy', 'Kopiera utseendet')}
          </button>
        )}
        {copied && copiedFrom && !(one && one.id === copied.fromId) && (
          <button
            type="button"
            data-testid="appearance-copy-look-paste"
            className="rounded px-1 py-0.5 text-left text-[11px] text-gray-700 hover:bg-gray-50"
            onClick={() => {
              const n = pasteLook(objects, copied, shapes, lookLabel);
              toast.success(t('lookCopy.pasted', 'Samma utseende som {{name}} på {{count}}', { name: nameOf(copiedFrom).toLowerCase(), count: n }));
            }}
          >
            {t('lookCopy.paste', 'Klistra in utseendet från {{name}}', { name: nameOf(copiedFrom).toLowerCase() })}
          </button>
        )}
        {one && alikes.length > 0 && (
          <button
            type="button"
            data-testid="appearance-copy-look-alikes"
            className="rounded px-1 py-0.5 text-left text-[11px] text-gray-700 hover:bg-gray-50"
            onClick={() => {
              const n = pasteLook(alikes, copyLook(one, shapes), shapes, lookLabel);
              toast.success(t('lookCopy.alikesDone', 'Samma utseende på {{count}} till i rummet. Ångra tar tillbaka alla.', { count: n }));
            }}
          >
            {t('lookCopy.alikes', 'Samma utseende på alla {{count}} {{name}} i rummet', { count: alikes.length + 1, name: nameOf(one).toLowerCase() })}
          </button>
        )}
      </div>
    </div>
  );
}

function common<T>(values: T[]): T | null {
  return values.length && values.every((v) => v === values[0]) ? values[0] : null;
}
