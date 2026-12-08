/**
 * The one panel at the bottom left: every legend the plan has, as tabs.
 * Floor and El & tak used to float as two panels in the same spot and cover
 * each other (and, on a narrow window, the tool rail). A tab shows only when
 * its legend has something to list; with one, the header is just its title.
 * Above the legends, for whoever may edit, "Se över ritningen" while the plan has
 * something the planner can now do better (review/).
 */

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useFloorLegend, useFloorSummary } from './FloorLegend';
import { useElectricalLegend } from './ElectricalLegend';
import { usePhaseLegend } from './PhaseLegend';
import { PlanReviewRow, usePlanReview } from './review/PlanReviewRow';
import { useEditorUiStore } from './state/uiStore';

/**
 * Folded to one line from the start (dom 3 dec § 6.2, Modulreglerna: läget krymper till en rad); opened, it stays open
 * the next time, as the person left it.
 */
const OPEN_KEY = 'rf.legendOpen';
const startsOpen = () => {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(OPEN_KEY) === '1';
  } catch {
    return false;
  }
};

export function LegendDock({ canEdit = false }: { canEdit?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(startsOpen);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    try {
      window.localStorage.setItem(OPEN_KEY, open ? '1' : '0');
    } catch {
      /* private mode: it starts folded next time */
    }
  }, [open]);
  const summary = useFloorSummary();
  const dec = (v: number) => v.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const floor = useFloorLegend();
  const el = useElectricalLegend();
  const phase = usePhaseLegend();
  const review = usePlanReview();
  // While an import asks its questions, its dock is the one place to look: the list joins it at the end.
  const importAsking = useEditorUiStore((s) => s.importQuestions !== null || s.importStages !== null);
  const findings = canEdit && !importAsking ? review : [];

  const tabs = [
    // An ombyggnadsritning is read for what goes and what comes first.
    { id: 'phase', label: t('legendDock.phase', 'Rivs/nytt'), body: phase },
    { id: 'floor', label: t('legendDock.floor', 'Golv'), body: floor },
    { id: 'el', label: t('legendDock.el', 'El'), body: el },
  ].filter((tab) => tab.body);
  if (tabs.length === 0 && findings.length === 0) return null;
  const active = tabs.find((tab) => tab.id === picked) ?? tabs[0];
  // The folded line sums the floors only when the floors are what it holds (on El & tak it said "Golv 49,8 m²").
  const folded = !open && summary && active?.id === 'floor' ? summary : null;

  const Chevron = open ? ChevronDown : ChevronUp;
  return (
    <div
      className="absolute bottom-4 left-[calc(var(--rf-dock-w,0px)+var(--rf-left-w,0px)+5rem)] z-30 max-w-[min(20rem,calc(100%-6rem))] rounded-lg border bg-white/95 text-xs shadow-lg backdrop-blur max-md:bottom-20"
      data-testid="legend-dock"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <PlanReviewRow findings={findings} />
      {active && (
      <div className="flex items-center gap-1 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
        {/* The title opens it too: on a phone the word is what people tap (blind review 21 okt). */}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className={`mr-2 hover:text-gray-900 ${!folded ? 'uppercase' : 'normal-case tracking-normal text-gray-700 tabular-nums'}`}
          data-testid="legend-dock-title"
        >
          {!folded
            ? t('floorLegend.title', 'Teckenförklaring')
            : folded.kinds > 0
              ? t('floorLegend.summary', 'Golv {{m2}} m² · {{count}} golv', { m2: dec(folded.m2), count: folded.kinds })
              : t('floorLegend.summaryArea', 'Golv {{m2}} m²', { m2: dec(folded.m2) })}
        </button>
        {open && tabs.length > 1 &&
          tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setPicked(tab.id);
                setOpen(true);
              }}
              aria-pressed={tab.id === active.id}
              data-testid={`legend-tab-${tab.id}`}
              className={`rounded px-1.5 py-0.5 ${tab.id === active.id ? 'bg-gray-100 text-gray-900' : 'hover:text-gray-900'}`}
            >
              {tab.label}
            </button>
          ))}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? t('legendDock.hide', 'Fäll ihop') : t('legendDock.show', 'Visa')}
          data-testid="legend-dock-toggle"
          className="ml-auto rounded p-0.5 hover:text-gray-900"
        >
          <Chevron className="h-3.5 w-3.5" />
        </button>
      </div>
      )}
      {open && active && <div className="border-t">{active.body}</div>}
    </div>
  );
}
