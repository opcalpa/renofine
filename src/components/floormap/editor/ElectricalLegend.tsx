/**
 * Teckenförklaring on El & tak: each symbol the plan uses, with how many,
 * drawn by the same code that draws the sheet ("3 Dubbeluttag", "1 Dimmer").
 * Plus the amber mark for a light without a switch or a switch without a
 * light, the open questions the electrician would otherwise phone about.
 * Shown in LegendDock.
 */

import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { REACH_CLASS, reachProps } from './legendReach';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../store';
import type { UnifiedObjectDefinition } from '../objectLibrary/types';
import { OBJECT_STYLE } from '../objectLibrary/grammar/objectStyle';
import { getObjectDef } from './objects/objectModel';
import { switchLinks } from './objects/switchLinks';
import { activeSheet } from './sheets';
import { LONE_COLOR, traceSymbol } from './render/ElectricalSymbol';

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

/** The El & tak legend's rows, or null off that sheet or with no electrical objects. */
/** The plan's symbols of one sort: the row's way in. */
const symbolsOf = (defId: string) => {
  const s = useFloorMapStore.getState();
  return s.shapes.filter((x) => (!s.currentPlanId || !x.planId || x.planId === s.currentPlanId) && getObjectDef(x)?.id === defId).map((x) => x.id);
};

export function useElectricalLegend(): ReactNode {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const hidden = useFloorMapStore((s) => s.projectSettings.hiddenObjectCategories);
  const patterns = useFloorMapStore((s) => s.projectSettings.showSurfacePatterns);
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
    <ul className="space-y-1.5 px-3 py-2.5" data-testid="el-legend">
      {rows.map(({ def, n }) => (
        <li key={def.id} className={`flex items-center gap-2 ${REACH_CLASS}`} {...reachProps(() => symbolsOf(def.id), `el-legend-row-${def.id}`)}>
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
  );
}
