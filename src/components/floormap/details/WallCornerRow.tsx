/**
 * "Rundat hörn" in Väggdetaljer (BACKLOG rounded-corners-on-polygons step 2):
 * the wall and the walls at its corners drawn small, a dot on each corner that
 * can be rounded, and one radius in mm for the picked ones, measured on the
 * inside of the bend. Same gesture as Rundade hörn on an own object. The room
 * on the inside follows the bend.
 */

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { useEditorUiStore } from '../editor/state/uiStore';
import { getWallGraph } from '../editor/geometry/wallGraph';
import { cornerRadiusChanges, wallCornerTargets } from '../editor/geometry/wallCornerTargets';
import type { WallEnd } from '../editor/geometry/wallCorners';
import { OBJECT_STYLE } from '../objectLibrary/grammar/objectStyle';
import { MmField } from './ObjectDetailsPanel';
import { Row } from './panelParts';

const BOX = 200;
const PAD = 14;

export function WallCornerRow({ wall, disabled, open, onToggle }: { wall: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const request = useEditorUiStore((s) => s.wallDetailsCorner);
  const targets = wallCornerTargets(shapes, planId, wall.id);
  const [picked, setPicked] = useState<WallEnd[] | null>(request ? [request.end] : null);
  useEffect(() => setPicked(request ? [request.end] : null), [wall.id, request]);
  if (!targets.length) return null;

  const chosen = (picked ?? targets.map((c) => c.end)).filter((e) => targets.some((c) => c.end === e));
  const rounded = targets.filter((c) => c.radiusMM > 0);
  const value = rounded.length
    ? t('wallCorner.value', '{{mm}} mm', { mm: [...new Set(rounded.map((c) => c.radiusMM))].map((r) => r.toLocaleString('sv-SE')).join(' / ') })
    : t('wallCorner.none', 'skarpt');

  // The wall and the walls at its corners, as the plan draws them, fitted into the box.
  const graph = getWallGraph(shapes, planId);
  const ids = new Set([wall.id, ...targets.map((c) => c.other.wallId)]);
  const outlines = graph.outlines.filter((o) => ids.has(o.wallId));
  const all = outlines.flatMap((o) => o.points);
  if (!all.length) return null;
  const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const size = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) || 1;
  const k = (BOX - 2 * PAD) / size;
  const height = 2 * PAD + (Math.max(...ys) - minY) * k;
  const width = 2 * PAD + (Math.max(...xs) - minX) * k;
  const at = (p: { x: number; y: number }) => ({ x: PAD + (p.x - minX) * k, y: PAD + (p.y - minY) * k });

  const setRadius = (mm: number) => {
    // One step for all picked corners; each builds on the last (a wall may sit at both).
    let work = useFloorMapStore.getState().shapes;
    const touched = new Map<string, FloorMapShape['metadata']>();
    for (const c of targets.filter((x) => chosen.includes(x.end))) {
      for (const ch of cornerRadiusChanges(work, wall.id, c, mm)) {
        touched.set(ch.id, ch.updates.metadata);
        work = work.map((s) => (s.id === ch.id ? { ...s, metadata: ch.updates.metadata } : s));
      }
    }
    execute('shapes.update', { label: t('wallCorner.undo', 'Runda hörn'), changes: [...touched].map(([id, metadata]) => ({ id, updates: { metadata } })) });
  };
  const toggle = (end: WallEnd) => setPicked(chosen.includes(end) ? chosen.filter((e) => e !== end) : [...chosen, end]);
  const pickedRadius = targets.find((c) => chosen.includes(c.end))?.radiusMM ?? 0;

  return (
    <Row id="wall-corner" label={t('wallCorner.row', 'Rundat hörn')} value={value} unset={!rounded.length} open={open} onToggle={onToggle}>
      <svg width={width} height={height} className="mb-2 block" data-testid="wall-corner-preview">
        {outlines.map((o) => (
          <polygon
            key={o.wallId}
            points={o.points.map((p) => `${at(p).x},${at(p).y}`).join(' ')}
            fill={o.wallId === wall.id ? OBJECT_STYLE.ink : OBJECT_STYLE.tone}
            stroke={OBJECT_STYLE.ink}
            strokeWidth={0.75}
          />
        ))}
        {targets.map((c) => {
          const p = at({ x: c.at.x + c.bisector.x * c.insideReach, y: c.at.y + c.bisector.y * c.insideReach });
          const on = chosen.includes(c.end);
          return (
            <circle
              key={c.end}
              cx={p.x}
              cy={p.y}
              r={6}
              role="checkbox"
              aria-checked={on}
              aria-label={t('wallCorner.corner', 'Hörnet vid väggens {{which}}', { which: c.end === 'start' ? t('wallCorner.start', 'början') : t('wallCorner.end', 'slut') })}
              data-testid={`wall-corner-${c.end}`}
              onClick={() => !disabled && toggle(c.end)}
              className={disabled ? undefined : 'cursor-pointer'}
              fill={on ? '#2563eb' : '#ffffff'}
              stroke={on ? '#2563eb' : OBJECT_STYLE.ink}
              strokeWidth={1}
            />
          );
        })}
      </svg>
      <p className="mb-2 text-[11px] text-gray-500">
        {targets.length > 1
          ? t('wallCorner.helpTwo', 'Klicka på hörnen som ska rundas. Radien mäts på insidan av böjen, och golvet följer med.')
          : t('wallCorner.help', 'Radien mäts på insidan av böjen, och golvet följer med. 0 gör hörnet skarpt igen.')}
      </p>
      <MmField
        label={t('wallCorner.radius', 'Radie')}
        value={pickedRadius}
        min={0}
        onCommit={setRadius}
        disabled={disabled || chosen.length === 0}
        testId="wall-corner-radius"
      />
    </Row>
  );
}
