/**
 * Rundade hörn (BACKLOG rounded-corners-on-polygons) for an own object: the
 * object's outline drawn small, a dot on each corner to pick it (all picked
 * to start), and one radius in mm for the picked corners. The funkis
 * protrusion by the balcony door, the round end of a bench.
 */

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { objectCornerRadiiMM, objectFootprintMM, objectOutlineMM, rectCornersMM } from '../editor/objects/objectModel';
import { OBJECT_STYLE } from '../objectLibrary/grammar/objectStyle';
import { MmField } from './ObjectDetailsPanel';
import { Row } from './panelParts';
import { useEditorUiStore } from '../editor/state/uiStore';

const BOX = 160;

export function CornerRadiiRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const corners = objectFootprintMM(shape) ?? rectCornersMM(shape);
  // Opened from a corner's grip: that corner picked (hörnets grepp, dom 8 dec § 5).
  const ask = useEditorUiStore((s) => s.objectDetailsRow);
  const [picked, setPicked] = useState<number[] | null>(ask?.id === shape.id && ask.row === 'object-corners' && ask.corner !== undefined ? [ask.corner] : null);
  useEffect(() => {
    if (ask?.id === shape.id && ask.row === 'object-corners' && ask.corner !== undefined) setPicked([ask.corner]);
  }, [ask, shape.id]);
  if (!corners) return null;
  const radii = objectCornerRadiiMM(shape) ?? corners.map(() => 0);
  const chosen = picked ?? corners.map((_, i) => i);
  const rounded = radii.filter((r) => r > 0);
  const value = rounded.length
    ? t('cornerRadii.value', '{{count}} hörn · r {{mm}} mm', { count: rounded.length, mm: [...new Set(rounded.map(Math.round))].join('/') })
    : t('cornerRadii.none', 'inga');

  // Fit the outline into the preview box.
  const outline = objectOutlineMM(shape) ?? corners;
  const xs = corners.map((p) => p.x), ys = corners.map((p) => p.y);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const size = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) || 1;
  const k = (BOX - 24) / size;
  const height = 24 + (Math.max(...ys) - minY) * k;
  const at = (p: { x: number; y: number }) => ({ x: 12 + (p.x - minX) * k, y: 12 + (p.y - minY) * k });

  const setRadius = (mm: number) => {
    const next = corners.map((_, i) => (chosen.includes(i) ? Math.max(0, Math.round(mm)) : radii[i] ?? 0));
    execute('shape.update', {
      id: shape.id,
      updates: { metadata: { ...shape.metadata, cornerRadiiMM: next.some((r) => r > 0) ? next : undefined } },
    });
  };
  const toggleCorner = (i: number) => setPicked(chosen.includes(i) ? chosen.filter((c) => c !== i) : [...chosen, i]);
  const pickedRadius = chosen.length ? radii[chosen[0]] ?? 0 : 0;

  return (
    <Row id="object-corners" label={t('cornerRadii.row', 'Rundade hörn')} value={value} unset={!rounded.length} open={open} onToggle={onToggle}>
      <svg width={BOX} height={height} className="mb-2 block" data-testid="corner-radii-preview">
        <polygon
          points={outline.map((p) => `${at(p).x},${at(p).y}`).join(' ')}
          fill={OBJECT_STYLE.tone}
          stroke={OBJECT_STYLE.ink}
          strokeWidth={1}
        />
        {corners.map((p, i) => {
          const c = at(p);
          const on = chosen.includes(i);
          return (
            <circle
              key={i}
              cx={c.x}
              cy={c.y}
              r={6}
              role="checkbox"
              aria-checked={on}
              aria-label={t('cornerRadii.corner', 'Hörn {{n}}', { n: i + 1 })}
              data-testid={`corner-radii-corner-${i}`}
              onClick={() => !disabled && toggleCorner(i)}
              className={disabled ? undefined : 'cursor-pointer'}
              fill={on ? '#2563eb' : '#ffffff'}
              stroke={on ? '#2563eb' : OBJECT_STYLE.ink}
              strokeWidth={1}
            />
          );
        })}
      </svg>
      <p className="mb-2 text-[11px] text-gray-500">
        {t('cornerRadii.help', 'Klicka på hörnen som ska rundas. Radien gäller de markerade.')}
      </p>
      <MmField
        label={t('cornerRadii.radius', 'Radie')}
        value={pickedRadius}
        min={0}
        onCommit={setRadius}
        disabled={disabled || chosen.length === 0}
        testId="corner-radii-radius"
      />
    </Row>
  );
}
