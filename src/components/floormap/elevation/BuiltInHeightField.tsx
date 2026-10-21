/**
 * F112: how high the oven sits in its tall unit (the microwave in its wall
 * cabinet), as a number to type. It came at the standard height with no way
 * to say "450 från golvet" as the drawing does. The oven moves inside the
 * unit only: the number is kept between the unit's underside and its top.
 * The wall view and 3D draw it from the same row, so all three follow.
 */

import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { getObjectDef, objectGrammarContext } from '../editor/objects/objectModel';
import { standUnderMM } from '../objectLibrary/grammar/rules';
import { objectSize, objectSizeUpdates } from '../editor/objects/objectSize';
import { isBuiltInDef } from '../editor/objects/housing';
import { builtInto, objectChildren } from '../editor/objects/objectHost';

interface BuiltIn {
  appliance: FloorMapShape;
  host: FloorMapShape;
  kind: 'oven' | 'microwave';
}

/** The built-in appliance a selected unit holds (or the appliance itself, when it is the one selected). */
export function builtInOf(shape: FloorMapShape, shapes: FloorMapShape[]): BuiltIn | null {
  const front = (s: FloorMapShape) => {
    const g = getObjectDef(s)?.grammar;
    return g?.kind === 'appliance' && (g.front === 'oven' || g.front === 'microwave') ? g.front : null;
  };
  const own = front(shape);
  if (own) {
    const into = builtInto(shape, shapes);
    return into ? { appliance: shape, host: into.host, kind: own } : null;
  }
  const child = objectChildren(shape.id, shapes).find((c) => isBuiltInDef(getObjectDef(c)) && builtInto(c, shapes));
  const kind = child ? front(child) : null;
  return child && kind ? { appliance: child, host: shape, kind } : null;
}

/** The height the appliance may take, mm from the floor: inside its unit's body (above the plinth), top and bottom. */
export function builtInRange(host: FloorMapShape, appliance: FloorMapShape): { min: number; max: number } | null {
  const hs = objectSize(host);
  const as = objectSize(appliance);
  if (!hs || !as || hs.height == null || as.height == null) return null;
  const bottom = hs.bottom ?? 0;
  const stand = standUnderMM(getObjectDef(host)?.grammar, hs.height, objectGrammarContext(host));
  return { min: Math.round(bottom + stand), max: Math.round(bottom + hs.height - as.height) };
}

export function BuiltInHeightField({ shape, testId }: { shape: FloorMapShape; testId: string }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const fresh = shapes.find((s) => s.id === shape.id) ?? shape;
  const found = builtInOf(fresh, shapes);
  if (!found) return null;
  const range = builtInRange(found.host, found.appliance);
  const bottom = Math.round(objectSize(found.appliance)?.bottom ?? 0);
  if (!range) return null;
  const label =
    found.kind === 'oven' ? t('builtInHeight.oven', 'Ugnen sitter') : t('builtInHeight.microwave', 'Mikron sitter');

  const commit = (raw: string) => {
    const typed = parseInt(raw, 10);
    if (!Number.isFinite(typed) || typed === bottom) return;
    const mm = Math.max(range.min, Math.min(range.max, typed));
    const updates = objectSizeUpdates(found.appliance, { bottom: mm }, useFloorMapStore.getState().shapes);
    if (updates) execute('shape.update', { id: found.appliance.id, updates });
    if (mm !== typed) {
      toast(t('builtInHeight.kept', 'Den får plats mellan {{min}} och {{max}} mm i skåpet, så den sitter på {{mm}}.', {
        min: range.min.toLocaleString('sv-SE'),
        max: range.max.toLocaleString('sv-SE'),
        mm: mm.toLocaleString('sv-SE'),
      }));
    }
  };

  return (
    <label className="flex items-center gap-1 text-xs text-gray-500" title={t('builtInHeight.title', 'Höjden från golvet till underkanten. Den flyttas bara inuti skåpet.')}>
      <span>{label}</span>
      <input
        key={`${found.appliance.id}-${bottom}`}
        type="number"
        data-testid={testId}
        className="h-7 w-16 rounded-md border px-1.5 text-right text-xs text-gray-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-primary"
        defaultValue={bottom}
        min={range.min}
        max={range.max}
        step={10}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        onBlur={(e) => commit(e.target.value)}
      />
      <span>{t('builtInHeight.fromFloor', 'mm från golvet')}</span>
    </label>
  );
}
