/**
 * Typing a custom object's exact measures where it stands (Carl 1 dec: "dubbelklicka på mått och ändra exakta mått
 * manuellt på skivor, stångar och allt custom made, precis som ändra dimensioner på väggar"). Width, depth and height
 * in mm; Enter or leaving the box keeps them, Esc lets go. One undo step. The same box in the plan and in 3D.
 */
import { isStraightFireplace } from './objects/hearth';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from './core/commands';
import { objectSize, objectSizeUpdates, gripLimits } from './objects/objectSize';
import { getObjectDef } from './objects/objectModel';

/** What gets the box: the things you make yourself (boards, your own box), not a catalogue sofa. */
export function hasTypedSize(shape: FloorMapShape | undefined | null): boolean {
  const def = shape ? getObjectDef(shape) : null;
  return !!def && def.category === 'custom' && def.id !== 'imported_fixture';
}

type Key = 'width' | 'depth' | 'height';
const KEYS: Key[] = ['width', 'depth', 'height'];

export function ObjectSizeFields({ id, onClose }: { id: string; onClose: () => void }) {
  const { t } = useTranslation();
  const shape = useFloorMapStore((s) => s.shapes.find((x) => x.id === id));
  const size = shape ? objectSize(shape) : null;
  const [values, setValues] = useState<Record<Key, string>>({ width: '', depth: '', height: '' });
  const first = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    done.current = false;
    const s = shape ? objectSize(shape) : null;
    if (!s) return;
    setValues({ width: String(Math.round(s.width)), depth: String(Math.round(s.depth ?? 0)), height: String(Math.round(s.height ?? 0)) });
    requestAnimationFrame(() => first.current?.select());
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shape || !size) return null;
  const { min } = gripLimits(shape);

  const commit = () => {
    if (done.current) return;
    done.current = true;
    const next: Partial<Record<Key, number>> = {};
    for (const k of KEYS) {
      const n = parseInt(values[k], 10);
      const was = Math.round((k === 'width' ? size.width : size[k]) ?? 0);
      if (Number.isFinite(n) && n !== was) next[k] = Math.max(min, n);
    }
    const all = useFloorMapStore.getState().shapes;
    const current = all.find((s) => s.id === id);
    const updates = current && Object.keys(next).length ? objectSizeUpdates(current, next, all) : null;
    if (updates) execute('shape.update', { id, updates });
    onClose();
  };

  const label: Record<Key, string> = {
    width: t('objectSize.width', 'B'),
    depth: t('objectSize.depth', 'D'),
    height: t('objectSize.height', 'H'),
  };
  const title: Record<Key, string> = {
    width: t('floormap.3dGrip.width', 'Bredd'),
    depth: isStraightFireplace(shape) ? t('fireplace.out', 'Går ut i rummet') : t('floormap.3dGrip.depth', 'Djup'),
    height: t('floormap.3dGrip.height', 'Höjd'),
  };

  return (
    <div
      data-testid="object-size-fields"
      className="flex items-center gap-1 rounded-md border bg-white px-1.5 py-1 shadow-lg"
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onBlur={(e) => {
        // Leaving the box keeps the measures; moving between its fields does not.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) commit();
      }}
    >
      {KEYS.map((k, i) => (
        <label key={k} className="flex items-center gap-0.5 text-[11px] text-gray-500" title={title[k]}>
          {label[k]}
          <input
            ref={i === 0 ? first : undefined}
            type="number"
            min={min}
            step={1}
            autoFocus={i === 0}
            data-testid={`object-size-${k}`}
            className="h-7 w-16 rounded border px-1 text-right text-xs tabular-nums text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
            value={values[k]}
            onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') commit();
              if (e.key === 'Escape') {
                done.current = true;
                onClose();
              }
            }}
          />
        </label>
      ))}
      <span className="text-[11px] text-gray-500">mm</span>
    </div>
  );
}
