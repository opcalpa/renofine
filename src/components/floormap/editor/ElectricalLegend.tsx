/**
 * Teckenförklaring on El & tak: each symbol the plan uses, with how many,
 * drawn by the same code that draws the sheet ("3 Dubbeluttag", "1 Dimmer").
 * Plus the amber mark for a light without a switch or a switch without a
 * light, the open questions the electrician would otherwise phone about.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useFloorMapStore } from '../store';
import type { UnifiedObjectDefinition } from '../objectLibrary/types';
import { OBJECT_STYLE } from '../objectLibrary/grammar/objectStyle';
import { getObjectDef } from './objects/objectModel';
import { switchLinks } from './objects/switchLinks';
import { activeSheet } from './sheets';
import { LONE_COLOR, traceSymbol } from './render/ElectricalSymbol';

const startsOpen = () => typeof window === 'undefined' || window.matchMedia('(min-width: 768px)').matches;

const SymbolSwatch = ({ def }: { def: UnifiedObjectDefinition }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const spec = def.electrical;
    if (!canvas || !spec) return;
    const dpr = window.devicePixelRatio || 1;
    const W = 32, H = 22, S = 20;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const c = canvas.getContext('2d');
    if (!c) return;
    c.scale(dpr, dpr);
    c.strokeStyle = OBJECT_STYLE.ink;
    c.fillStyle = OBJECT_STYLE.ink;
    c.lineWidth = 1;
    c.lineCap = 'round';
    c.translate(W / 2, H / 2);
    const onWall = def.wallBehavior.attachesToWall;
    c.beginPath();
    traceSymbol(c, spec, S, onWall ? -H / 2 + 1 : 0, W - 4, 1200);
    c.stroke();
  }, [def]);
  return <canvas ref={ref} className="mt-px h-[22px] w-8 shrink-0" />;
};

export function ElectricalLegend() {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const hidden = useFloorMapStore((s) => s.projectSettings.hiddenObjectCategories);
  const patterns = useFloorMapStore((s) => s.projectSettings.showSurfacePatterns);
  const [open, setOpen] = useState(startsOpen);
  const onSheet = activeSheet({ hiddenObjectCategories: hidden ?? [], showSurfacePatterns: !!patterns })?.id === 'electrical';

  const { rows, lone } = useMemo(() => {
    const onPlan = shapes.filter((s) => !planId || s.planId === planId || !s.planId);
    const counts = new Map<string, { def: UnifiedObjectDefinition; n: number }>();
    for (const s of onPlan) {
      const def = getObjectDef(s);
      if (!def?.electrical) continue;
      const row = counts.get(def.id) ?? { def, n: 0 };
      row.n += 1;
      counts.set(def.id, row);
    }
    const links = switchLinks(onPlan);
    return { rows: [...counts.values()], lone: links.loneLights.length + links.loneSwitches.length };
  }, [shapes, planId]);

  if (!onSheet || rows.length === 0) return null;

  return (
    <div
      className="absolute bottom-4 left-20 z-30 max-w-[min(20rem,calc(100%-6rem))] rounded-lg border bg-white/95 text-xs shadow-lg backdrop-blur max-md:bottom-20 max-md:left-4"
      data-testid="el-legend"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500"
      >
        {t('elLegend.title', 'Teckenförklaring')}
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <ul className="space-y-1.5 border-t px-3 py-2.5">
          {rows.map(({ def, n }) => (
            <li key={def.id} className="flex items-center gap-2" data-testid={`el-legend-row-${def.id}`}>
              <SymbolSwatch def={def} />
              <span className="flex-1 text-gray-900">{t(def.nameKey, def.name)}</span>
              <span className="tabular-nums text-gray-500">{n}</span>
            </li>
          ))}
          {lone > 0 && (
            <li className="flex items-center gap-2 border-t pt-2" data-testid="el-legend-lone">
              <span className="flex w-8 shrink-0 justify-center">
                <span className="h-[5px] w-[5px] rounded-full" style={{ backgroundColor: LONE_COLOR }} />
              </span>
              <span className="flex-1 text-gray-900">{t('elLegend.lone', 'Ej kopplad till brytare eller lampa')}</span>
              <span className="tabular-nums text-gray-500">{lone}</span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
