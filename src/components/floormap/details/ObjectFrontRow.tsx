/**
 * "Front" in Objektdetaljer, right under Mått (dom 7 dec, canvas "Front"): the
 * carcass is the object and its measures are the carcass's; the front is what
 * you see, picked as a picture drawn the way the wall view draws it. Every
 * cabinet has one (base, wall, tall) and so has an integrated dishwasher; the
 * pictures change with the sort. "Anpassa raderna" opens the rows themselves.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { objectGrammarContext } from '../editor/objects/objectModel';
import { elevationPrims } from '../objectLibrary/grammar/rules';
import { FRONT_PRESETS, presetRows, type FrontPreset } from '../objectLibrary/grammar/frontRows';
import { fillColor, primPath } from '../objectLibrary/grammar/toSymbol';
import { OBJECT_STYLE, lineInk } from '../objectLibrary/grammar/objectStyle';
import { cn } from '@/lib/utils';
import { frontOf, frontPresetLabel, pickFront, type FrontOf } from './frontOf';
import { FrontRowsEditor } from './FrontRowsEditor';
import { Row } from './panelParts';

/** The front as the wall view draws it, small: the same prims, the same ink. */
function FrontPicture({ f, preset, size }: { f: FrontOf; preset: FrontPreset; size: number }) {
  const prims = elevationPrims(f.spec, { w: f.w, d: f.h }, { ...f.ctx, frontRows: presetRows(preset, f.frontH) });
  const pad = Math.max(f.w, f.h) * 0.04;
  return (
    <svg width={size} height={size} viewBox={`${-pad} ${-pad} ${f.w + 2 * pad} ${f.h + 2 * pad}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {prims.map((p, i) => {
        const d = primPath(p);
        if (!d) return null;
        const line = 'line' in p ? p.line : 'hair';
        return (
          <path
            key={i}
            d={d}
            fill={fillColor('fill' in p ? p.fill : undefined, null) ?? 'none'}
            stroke={lineInk(line)}
            strokeWidth={OBJECT_STYLE.linePx[line]}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}

/** The pictures for one sort; `current` is ringed, null when the objects differ or have their own rows. */
export function FrontPictures({
  f,
  current,
  onPick,
  disabled,
  testPrefix,
  compact,
}: {
  f: FrontOf;
  current: FrontPreset | null;
  onPick: (p: FrontPreset) => void;
  disabled?: boolean;
  testPrefix: string;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn('grid gap-1.5', compact ? 'grid-cols-[repeat(auto-fill,minmax(64px,1fr))]' : 'grid-cols-3')} role="radiogroup" data-testid={`${testPrefix}-pictures`}>
      {FRONT_PRESETS[f.sort].map((p) => (
        <button
          key={p}
          type="button"
          role="radio"
          aria-checked={current === p}
          disabled={disabled}
          onClick={() => onPick(p)}
          data-testid={`${testPrefix}-${p}`}
          className={cn(
            'flex flex-col items-center gap-1 rounded-lg border px-1 py-1.5 text-[11px] leading-tight transition-colors',
            current === p ? 'border-primary bg-primary/5 font-medium text-primary' : 'border-gray-200 text-gray-700 hover:border-gray-400 hover:bg-gray-50',
          )}
        >
          <FrontPicture f={f} preset={p} size={compact ? 32 : 48} />
          <span className="min-w-0 whitespace-normal break-words text-center">{frontPresetLabel(t, p)}</span>
        </button>
      ))}
    </div>
  );
}

export function ObjectFrontRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const [custom, setCustom] = useState<string | null>(null);
  const f = frontOf(shape, shapes);
  if (!f) return null;
  const own = !!objectGrammarContext(shape).frontRows?.length;
  const value = f.preset ? frontPresetLabel(t, f.preset) : t('objectDetails.frontOwnRows', 'Egna rader');
  return (
    <Row id="object-front" label={t('objectDetails.front', 'Front')} value={value} open={open} onToggle={onToggle}>
      <FrontPictures f={f} current={f.preset} onPick={(p) => pickFront([shape.id], p, t('objectDetails.front', 'Front'))} disabled={disabled} testPrefix="object-front" />
      {/* The pictures are starting points; the rows are the front. */}
      {(own && !f.preset) || custom === shape.id ? (
        <FrontRowsEditor
          rows={f.rows}
          onChange={(next) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, front: { rows: next } } } })}
          disabled={disabled}
        />
      ) : (
        !disabled && (
          <button type="button" className="mt-2 text-xs text-gray-600 underline" onClick={() => setCustom(shape.id)} data-testid="object-front-custom">
            {t('objectDetails.frontCustom', 'Anpassa raderna')}
          </button>
        )
      )}
    </Row>
  );
}
