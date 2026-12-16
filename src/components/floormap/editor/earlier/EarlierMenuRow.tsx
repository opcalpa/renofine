/**
 * "Tidigare ›" in the menu of what is selected (Carl 16 dec): the selected parts' earlier states from the steps Ångra
 * holds, latest first, each with its measure. A click on one shows it as a ghost in the plan and in 3D and leaves it there;
 * "Sätt tillbaka" puts the selected parts back to it as one step, with Ångra, and nothing else on the drawing changes. Hidden when nothing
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
 * ago, then the original of a copy. A row is for looking: resting on it shows the state as a ghost, a click keeps the
 * ghost on the sheet while one looks round. Going back is its own button, on the row that is shown.
 */
export function EarlierList({ selected, itemClass, onDone }: { selected: FloorMapShape[]; itemClass: string; onDone?: () => void }) {
  const { t } = useTranslation();
  const { kept, rest, leave, keep, letGo } = useEarlierPreview();
  const { steps, originals } = useEarlier(selected);
  // What the pointer rests on goes with the list; what was kept stays.
  useEffect(() => leave, [leave]);

  const back = (step: EarlierStep) => {
    letGo();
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
  const ghostsOf = (step: EarlierStep) =>
    earlierGhosts(step.before, useFloorMapStore.getState().shapes, t('floormap.earlier.label', 'Tidigare {{what}}', { what: stepText(t, step, selected) }));
  const isKept = (step: EarlierStep) => kept?.entry === historyEntries()[step.index];
  const look = (step: EarlierStep) =>
    isKept(step) ? letGo() : keep({ entry: historyEntries()[step.index], selectedIds: [...useFloorMapStore.getState().selectedShapeIds], ghosts: ghostsOf(step) });

  return (
    <div onMouseLeave={leave}>
      {steps.map((step) => (
        <StateRow
          key={step.index}
          itemClass={itemClass}
          testId="earlier-step"
          text={stepText(t, step, selected)}
          ago={t('floormap.earlier.ago', '{{count}} steg sedan', { count: step.stepsAgo })}
          shown={isKept(step)}
          onRest={() => rest(ghostsOf(step))}
          onLook={() => look(step)}
          onBack={() => back(step)}
        />
      ))}
      {originals.length > 0 && (
        // The original of what is selected is on the sheet already, unless an earlier state is kept in its place.
        <StateRow
          itemClass={itemClass}
          testId="original-state"
          title={t('floormap.original.hint', 'Måtten från ritningen du kopierade. Inget annat på ritningen ändras.')}
          text={backToOriginalText(t, originals)}
          shown={!kept}
          onRest={() => rest(originals)}
          onLook={letGo}
          onBack={() => {
            letGo();
            backToOriginal(t, originals);
            onDone?.();
          }}
        />
      )}
      <p className="px-2 py-1 text-[11px] text-gray-400">{t('floormap.earlier.scope', 'Klicka för att titta, strecken ligger kvar. Listan går tillbaka till när ritningen öppnades.')}</p>
    </div>
  );
}

/** One state: the row looks, and under the row that is shown stands the button that goes back to it. */
function StateRow({ itemClass, testId, text, ago, title, shown, onRest, onLook, onBack }: {
  itemClass: string;
  testId: string;
  text: string;
  ago?: string;
  title?: string;
  shown: boolean;
  onRest: () => void;
  onLook: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className={shown ? 'rounded-md bg-gray-50' : undefined} onMouseEnter={onRest}>
      <button type="button" className={itemClass} data-testid={testId} aria-pressed={shown} title={title} onFocus={onRest} onClick={onLook}>
        <span className={`min-w-0 whitespace-normal ${shown ? 'font-medium text-gray-900' : ''}`}>{text}</span>
        {ago && <span className="ml-auto shrink-0 pl-2 text-[11px] text-gray-400">{ago}</span>}
      </button>
      {shown && (
        <button
          type="button"
          data-testid={`${testId}-back`}
          className="mb-1.5 ml-2 rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-100"
          onClick={onBack}
        >
          {t('floormap.earlier.putBack', 'Sätt tillbaka')}
        </button>
      )}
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
