/**
 * "Tidigare ›" in the menu of what is selected (Carl 16 dec): the selected parts' earlier states from the steps Ångra
 * holds, latest first, each with its measure. Resting on one shows it as a ghost in the plan and in 3D; a click puts the
 * selected parts back to it as one step, with Ångra, and nothing else on the drawing changes. Hidden when nothing
 * selected has changed since the drawing was opened.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ChevronRight, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape } from '../../types';
import { commit, historyEntries, undo } from '../core/executor';
import { openingHeights, openingWidthMM, wallFrame } from '../geometry/openingGeometry';
import { worldToMm } from '../core/units';
import { objectSize } from '../objects/objectSize';
import { earlierPatches, earlierSteps, type EarlierStep } from './earlier';
import { earlierGhosts, useEarlierPreview } from './earlierPreview';
import { useOriginalGhosts } from '../originals/useOriginals';
import { backToOriginal, backToOriginalText } from '../originals/backToOriginal';

const mm = (n: number) => Math.round(n).toLocaleString('sv-SE');

/** What a part measured: "900 × 2 100 mm", "3 400 mm", "600 × 560 mm", or null for a part without one measure. */
export function measureOf(t: TFunction, s: FloorMapShape): string | null {
  if (s.type === 'opening') {
    return t('floormap.original.openingMeasure', '{{width}} × {{height}} mm', { width: mm(openingWidthMM(s)), height: mm(openingHeights(s).heightMM) });
  }
  if (s.type === 'wall') {
    const f = wallFrame(s);
    return f ? t('floormap.original.wallMeasure', '{{length}} mm', { length: mm(worldToMm(f.length)) }) : null;
  }
  const size = objectSize(s);
  return size?.depth ? t('floormap.earlier.objectMeasure', '{{width}} × {{depth}} mm', { width: mm(size.width), depth: mm(size.depth) }) : null;
}

function stepText(t: TFunction, step: EarlierStep, selected: FloorMapShape[]): string {
  if (selected.length === 1) {
    const was = step.before.get(selected[0].id);
    const then = was ? measureOf(t, was) : null;
    return then && then !== measureOf(t, selected[0]) ? then : t('floormap.earlier.otherwise', 'Som före "{{step}}"', { step: step.label });
  }
  return t('floormap.earlier.many', 'Före "{{step}}" ({{count}} av de markerade)', { step: step.label, count: step.changed });
}

/** The earlier states of `selected` there are to go back to, and the original when they are a copy. */
export function useEarlier(selected: FloorMapShape[]) {
  const ids = new Set(selected.map((s) => s.id));
  const originals = useOriginalGhosts().filter((g) => ids.has(g.id));
  const steps = earlierSteps(selected, historyEntries());
  return { steps, originals, count: steps.length + (originals.length ? 1 : 0) };
}

/**
 * The list itself, the same in the menu and in the details panel: each earlier state with its measure and how long
 * ago, then the original of a copy. Resting on one shows it as a ghost; a click puts the selected back to it.
 */
export function EarlierList({ selected, itemClass, onDone }: { selected: FloorMapShape[]; itemClass: string; onDone?: () => void }) {
  const { t } = useTranslation();
  const show = useEarlierPreview((s) => s.show);
  const clear = useEarlierPreview((s) => s.clear);
  const { steps, originals } = useEarlier(selected);
  // The ghost goes with the list.
  useEffect(() => clear, [clear]);

  const back = (step: EarlierStep) => {
    clear();
    const shapes = useFloorMapStore.getState().shapes;
    const { patches, alongIds } = earlierPatches(step, selected, shapes, historyEntries());
    if (!patches.length) return;
    commit(t('floormap.earlier.undo', 'Tidigare'), patches);
    toast.success(t('floormap.earlier.done', 'Tillbaka till: {{what}}', { what: stepText(t, step, selected) }), {
      description: alongIds.length ? t('floormap.earlier.along', '{{count}} vägg(ar) som satt ihop med den följde med', { count: alongIds.length }) : undefined,
      action: { label: t('common.undo', 'Ångra'), onClick: () => undo() },
    });
    onDone?.();
  };
  const preview = (step: EarlierStep) =>
    show(earlierGhosts(step.before, useFloorMapStore.getState().shapes, t('floormap.earlier.label', 'Tidigare {{what}}', { what: stepText(t, step, selected) })));

  return (
    <div onMouseLeave={clear}>
      {steps.map((step) => (
        <button key={step.index} type="button" className={itemClass} data-testid="earlier-step" onMouseEnter={() => preview(step)} onFocus={() => preview(step)} onClick={() => back(step)}>
          <span className="min-w-0 whitespace-normal">{stepText(t, step, selected)}</span>
          <span className="ml-auto shrink-0 pl-2 text-[11px] text-gray-400">{t('floormap.earlier.ago', '{{count}} steg sedan', { count: step.stepsAgo })}</span>
        </button>
      ))}
      {originals.length > 0 && (
        <button
          type="button"
          className={itemClass}
          data-testid="original-back"
          title={t('floormap.original.hint', 'Måtten från ritningen du kopierade. Inget annat på ritningen ändras.')}
          onMouseEnter={clear}
          onClick={() => {
            clear();
            backToOriginal(t, originals);
            onDone?.();
          }}
        >
          <span className="min-w-0 whitespace-normal">{backToOriginalText(t, originals)}</span>
        </button>
      )}
      <p className="px-2 py-1 text-[11px] text-gray-400">{t('floormap.earlier.scope', 'Ändringar sedan ritningen öppnades. Bara det markerade ändras.')}</p>
    </div>
  );
}

export function EarlierMenuRow({ selected, className, onDone }: { selected: FloorMapShape[]; className: string; onDone?: () => void }) {
  const { t } = useTranslation();
  const { count } = useEarlier(selected);
  // A short list stands open: the original of a copy is one click away, as its own row was.
  const [open, setOpen] = useState(() => count <= 3);
  if (!count) return null;
  return (
    <div data-testid="earlier">
      <button className={className} data-testid="earlier-open" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Undo2 className="h-4 w-4" />
        {t('floormap.earlier.row', 'Tidigare')}
        <ChevronRight className={`ml-auto h-3.5 w-3.5 text-gray-400 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
        <div className="mb-1 ml-6 max-h-64 overflow-y-auto border-l pl-1">
          <EarlierList selected={selected} itemClass={className} onDone={onDone} />
        </div>
      )}
    </div>
  );
}
