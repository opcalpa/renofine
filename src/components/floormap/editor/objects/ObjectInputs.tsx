/**
 * Selection-row editors for a single selected library object: name + B×D for
 * custom objects, height + "från golv" for every object, a colour, and the
 * free-text finish instruction. Every commit is ONE shape.update (one undo
 * step); the values land where 2D, the wall view and 3D all read them.
 */

import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Check, Paintbrush } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { FloorMapShape } from '../../types';
import { execute } from '../core/commands';
import { updateRoomItemFinishForShape } from '../../utils/roomItemLink';
import { paintFromLegacy, paintSpecOf } from '@/lib/paintColour';
import { WALL_PAINT_CHIPS, wallPaintChip } from '../../utils/roomFinish';
import {
  getObjectDef,
  objectColor,
  objectDimensionsMM,
  objectElevationMM,
  objectHeightMM,
  objectVerticalUpdates,
} from './objectModel';
import { gripLimits, objectSizeUpdates } from './objectSize';
import { shownObjectName } from './objectName';
import { useFloorMapStore } from '../../store';

const INPUT_CLASS =
  'h-7 rounded-md border px-1.5 text-right text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary';

/** Enter/Escape blur (= commit on blur); keys never reach the canvas tools. */
const inputKeys = (commit: () => void) => ({
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur();
  },
  onBlur: commit,
});

/** Whole millimetres, as the field is typed in: a dragged object's 1 538.04 mm reads 1538, not "1538.0…". */
const mmText = (mm: number | null) => (mm != null ? String(Math.round(mm)) : '');

/** A numeric mm field that resets to `current` on invalid input. */
const useMmField = (current: number | null, resetKey: string) => {
  const [value, setValue] = useState(mmText(current));
  useEffect(() => {
    setValue(mmText(current));
  }, [resetKey, current]);
  const reset = () => setValue(mmText(current));
  return { value, setValue, reset };
};

/** Name + real width × depth (mm) for a custom object; the last × only when the height field follows it. */
const CustomNameAndSize = ({ shape, heightFollows }: { shape: FloorMapShape; heightFollows: boolean }) => {
  const { t } = useTranslation();
  const dims = objectDimensionsMM(shape);
  const shown = shownObjectName(shape.name, getObjectDef(shape), t, shape);
  const [name, setName] = useState(shown);
  const width = useMmField(dims?.width ?? null, shape.id);
  const depth = useMmField(dims?.depth ?? null, shape.id);

  useEffect(() => {
    setName(shown);
  }, [shape.id, shown]);

  const commitName = () => {
    const trimmed = name.trim();
    if (trimmed && trimmed !== shown) {
      execute('shape.update', { id: shape.id, updates: { name: trimmed } });
    } else {
      setName(shown);
    }
  };

  const commitSize = () => {
    const w = parseInt(width.value, 10);
    const d = parseInt(depth.value, 10);
    // A board goes down to 6 mm, as its grips do (Carl 1 dec: "varför kan jag inte spara en skiva som 19mm"); the rest 50.
    const { min } = gripLimits(shape);
    if (!dims || !Number.isFinite(w) || !Number.isFinite(d) || w < min || d < min) {
      width.reset();
      depth.reset();
      return;
    }
    const updates = objectSizeUpdates(shape, { width: w, depth: d }, useFloorMapStore.getState().shapes);
    if (updates) execute('shape.update', { id: shape.id, updates });
  };

  return (
    <>
      <input
        type="text"
        className={`${INPUT_CLASS.replace('text-right', 'text-left')} w-28`}
        value={name}
        placeholder={t('floormap.selection.customName', 'Namn')}
        title={t('floormap.selection.customNameTitle', 'Objektets namn')}
        data-testid="object-name"
        onChange={(e) => setName(e.target.value)}
        {...inputKeys(commitName)}
      />
      <input
        type="number"
        className={`${INPUT_CLASS} w-16`}
        value={width.value}
        min={gripLimits(shape).min}
        step={1}
        title={t('floormap.selection.customWidth', 'Bredd (mm)')}
        data-testid="object-width"
        onChange={(e) => width.setValue(e.target.value)}
        {...inputKeys(commitSize)}
      />
      ×
      <input
        type="number"
        className={`${INPUT_CLASS} w-16`}
        value={depth.value}
        min={gripLimits(shape).min}
        step={1}
        title={t('floormap.selection.customDepth', 'Djup (mm)')}
        data-testid="object-depth"
        onChange={(e) => depth.setValue(e.target.value)}
        {...inputKeys(commitSize)}
      />
      {/* The selection row has no height field (provlistan 8 dec: "600 × 300 ×" ended in nothing). */}
      {heightFollows && '×'}
    </>
  );
};

/** Height + bottom above the floor (mm) — every object, so 3D and the wall view are right. */
const HeightAndElevation = ({ shape, labelled }: { shape: FloorMapShape; labelled: boolean }) => {
  const { t } = useTranslation();
  const currentHeight = objectHeightMM(shape);
  const currentElevation = objectElevationMM(shape);
  const height = useMmField(currentHeight, shape.id);
  const elevation = useMmField(currentElevation, shape.id);

  const commitHeight = () => {
    const mm = parseInt(height.value, 10);
    if (!Number.isFinite(mm) || mm < Math.min(10, gripLimits(shape).min)) return height.reset();
    if (mm === currentHeight) return;
    execute('shape.update', { id: shape.id, updates: objectVerticalUpdates(shape, { heightMM: mm }) });
  };

  const commitElevation = () => {
    const mm = parseInt(elevation.value, 10);
    if (!Number.isFinite(mm) || mm < 0) return elevation.reset();
    if (mm === currentElevation) return;
    execute('shape.update', { id: shape.id, updates: objectVerticalUpdates(shape, { elevationMM: mm }) });
  };

  return (
    <>
      {labelled && <span title={t('floormap.selection.objectHeight', 'Höjd (mm)')}>H</span>}
      <input
        type="number"
        className={`${INPUT_CLASS} w-16`}
        value={height.value}
        min={Math.min(10, gripLimits(shape).min)}
        step={1}
        title={t('floormap.selection.objectHeight', 'Höjd (mm)')}
        data-testid="object-height"
        onChange={(e) => height.setValue(e.target.value)}
        {...inputKeys(commitHeight)}
      />
      mm
      <span className="ml-1 whitespace-nowrap">{t('floormap.selection.fromFloor', 'från golv')}</span>
      <input
        type="number"
        className={`${INPUT_CLASS} w-16`}
        value={elevation.value}
        min={0}
        step={10}
        title={t('floormap.selection.objectElevation', 'Underkant över golvet (mm)')}
        data-testid="object-elevation"
        onChange={(e) => elevation.setValue(e.target.value)}
        {...inputKeys(commitElevation)}
      />
      mm
    </>
  );
};

const Swatch = ({ color }: { color: string }) => (
  <span
    className="inline-block h-3.5 w-3.5 shrink-0 rounded-sm border border-black/15"
    style={{ backgroundColor: color }}
    data-testid="object-color-chip"
  />
);

/** Colour of the object itself: the room palette's chips + a free colour. */
const ObjectColorInput = ({ shape }: { shape: FloorMapShape }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const colorInputRef = useRef<HTMLInputElement>(null);
  const current = objectColor(shape);
  const chip = wallPaintChip(current);
  const currentLabel = chip ? t(chip.labelKey, chip.fallback) : current;

  const apply = (color: string | null) => {
    if (current === color) return;
    // Placed objects default to 'transparent'; clearing returns to that.
    execute('shape.update', { id: shape.id, updates: { color: color ?? 'transparent' } });
  };

  // The native picker fires `input` on every drag tick; commit only the final
  // `change` so a custom colour is one undo step, not fifty.
  const applyRef = useRef(apply);
  applyRef.current = apply;
  useEffect(() => {
    const el = colorInputRef.current;
    if (!el) return;
    const onChange = () => applyRef.current(el.value);
    el.addEventListener('change', onChange);
    return () => el.removeEventListener('change', onChange);
  }, [open]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 data-[state=open]:bg-gray-100"
          data-testid="object-color"
          title={
            currentLabel
              ? `${t('floormap.selection.objectColor', 'Färg')}: ${currentLabel}`
              : t('floormap.selection.objectColorTitle', 'Välj färg på objektet')
          }
        >
          <Paintbrush className="h-4 w-4" />
          {current && <Swatch color={current} />}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-2" data-testid="object-color-menu">
        <p className="pb-1.5 text-xs font-medium text-muted-foreground">
          {t('floormap.selection.objectColor', 'Färg')}
        </p>
        <div className="grid grid-cols-5 gap-1.5">
          {WALL_PAINT_CHIPS.map((c) => (
            <button
              key={c.hex}
              className={`flex h-7 w-7 items-center justify-center rounded-md border transition-transform hover:scale-110 ${
                current?.toLowerCase() === c.hex ? 'ring-2 ring-primary ring-offset-1' : 'border-black/15'
              }`}
              style={{ backgroundColor: c.hex }}
              data-testid={`object-color-${c.fallback.toLowerCase()}`}
              title={t(c.labelKey, c.fallback)}
              aria-label={t(c.labelKey, c.fallback)}
              onClick={() => {
                apply(c.hex);
                setOpen(false);
              }}
            >
              {current?.toLowerCase() === c.hex && <Check className="h-3.5 w-3.5 text-primary" />}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              ref={colorInputRef}
              type="color"
              className="h-6 w-6 cursor-pointer rounded border p-0"
              defaultValue={current ?? '#ffffff'}
              data-testid="object-color-custom"
            />
            {t('floormap.finish.customColor', 'Egen färg')}
          </label>
          {current && (
            <button
              className="rounded px-1.5 py-0.5 hover:bg-accent hover:text-foreground"
              data-testid="object-color-clear"
              onClick={() => {
                apply(null);
                setOpen(false);
              }}
            >
              {t('floormap.finish.clear', 'Ta bort')}
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};

/** Colour/material instruction for a single selected library object (P2). */
export const ObjectFinishInput = ({ shape, className = 'w-28' }: { shape: FloorMapShape; className?: string }) => {
  const { t } = useTranslation();
  const current = typeof shape.metadata?.finishColor === 'string' ? shape.metadata.finishColor : '';
  const [value, setValue] = useState(current);

  useEffect(() => {
    setValue(typeof shape.metadata?.finishColor === 'string' ? shape.metadata.finishColor : '');
  }, [shape.id, shape.metadata?.finishColor]);

  const commit = () => {
    const trimmed = value.trim();
    if (trimmed === current) return;
    execute('shape.update', {
      id: shape.id,
      // The typed line replaces the whole colour record, so the panel cannot
      // show an older code than the one just written here.
      updates: { metadata: { ...shape.metadata, finishColor: trimmed || undefined, paint: paintSpecOf(paintFromLegacy(trimmed)) ?? undefined } },
    });
    // Mirror to the room_items row so the instruction reaches room details +
    // the worker view. Fire-and-forget: canvas is source of truth.
    void updateRoomItemFinishForShape(shape.id, trimmed).catch(() => undefined);
  };

  return (
    <input
      type="text"
      className={`h-7 ${className} rounded-md border px-1.5 text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary`}
      value={value}
      placeholder={t('floormap.selection.finishColor', 'Kulör/finish')}
      title={t('floormap.selection.finishColorTitle', 'Kulör eller material, t.ex. "vit" eller "NCS S 3005-G80Y"')}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        // Escape throws the typing away; the blur then has nothing to save.
        if (e.key === 'Escape') flushSync(() => setValue(current));
        if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur();
      }}
      onBlur={commit}
    />
  );
};

/**
 * What the selection row offers for ONE selected library object: its name in the row, the rest
 * (height, from the floor, colour, finish) behind its ⋯ (`part="more"`, avskalningen 31 okt).
 */
export const ObjectInputs = ({ shape, part = 'all' }: { shape: FloorMapShape; part?: 'all' | 'bar' | 'more' }) => {
  const { t } = useTranslation();
  const def = getObjectDef(shape);
  const isCustom = def?.category === 'custom';
  // The row says what is selected: a mirror swapped in for a window otherwise shows only numbers.
  const label = !isCustom && def ? (shape.name?.trim() && shape.name.trim() !== def.name ? shape.name.trim() : t(def.nameKey, def.name)) : null;
  const bar = part !== 'more';
  const more = part !== 'bar';
  return (
    <>
      {bar && label && (
        <span className="max-w-[10rem] truncate pl-2 pr-1 text-xs font-medium text-gray-700" data-testid="object-name">
          {label}
        </span>
      )}
      {bar && isCustom && (
        <div className="flex items-center gap-1 pl-1.5 pr-1 text-xs text-gray-500">
          <CustomNameAndSize shape={shape} heightFollows={more} />
        </div>
      )}
      {more && (
        <>
          <div className="flex items-center gap-1 pl-1.5 pr-1 text-xs text-gray-500">
            <HeightAndElevation shape={shape} labelled={!isCustom} />
          </div>
          <ObjectColorInput shape={shape} />
          <ObjectFinishInput shape={shape} />
        </>
      )}
    </>
  );
};
