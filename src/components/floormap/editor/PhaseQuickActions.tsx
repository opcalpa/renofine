/**
 * Rivs and Nytt one click away (phasing-existing-demolish-new, beslut a): in
 * the wall's floating bar as two toggles, and in the right-click menu as rows
 * that say what each does. A pressed toggle pressed again sets the wall back
 * to befintligt. Same action as the details row: one undo step, and fasning
 * switches on when it was off.
 *
 * A wall that runs past more than one room (the bathroom's piece and the
 * kitchen's) offers its pieces as well (rest c): the right-click names the
 * piece under the pointer, the bar asks which piece. Picking one splits the
 * wall there and gives only that piece the phase.
 */

import { Check } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { commonPhase, isPhaseable, type Phase } from './phase';
import { applyPhase, applyPhaseToPart } from './phaseAction';
import { wallParts, type WallSpan } from './geometry/wallSplit';

const TOGGLE_CLASS =
  'flex h-8 items-center rounded-md px-2 text-xs font-medium transition-colors hover:bg-gray-100 hover:text-gray-900';

const partRoom = (part: WallSpan, t: TFunction) => part.room?.name?.trim() || t('phase.thisRoom', 'rummet');

/** The pieces of the one selected wall, when it runs past more than one room. */
function useWallParts(shapes: FloorMapShape[]): { wall: FloorMapShape; parts: WallSpan[] } | null {
  const all = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const wall = shapes.length === 1 && shapes[0].type === 'wall' && isPhaseable(shapes[0]) ? shapes[0] : null;
  return useMemo(() => {
    if (!wall) return null;
    const parts = wallParts(wall, all, planId);
    return parts.length ? { wall, parts } : null;
  }, [wall, all, planId]);
}

/** Two toggles for the wall's bar: "Rivs" and "Nytt". */
export function PhaseToggles({ shapes }: { shapes: FloorMapShape[] }) {
  const { t } = useTranslation();
  const phaseable = shapes.filter(isPhaseable);
  const split = useWallParts(phaseable);
  if (!phaseable.length) return null;
  const current = commonPhase(phaseable);
  const toggle = (phase: Phase) => applyPhase(phaseable, current === phase ? 'existing' : phase);
  const items: { phase: Phase; label: string; hint: string; question: string }[] = [
    {
      phase: 'demolish',
      label: t('phase.toolbarDemolish', 'Rivs'),
      hint: current === 'demolish'
        ? t('phase.toolbarDemolishOff', 'Rivs. Klicka för att låta den stå kvar')
        : t('phase.toolbarDemolishHint', 'Rivs: ritas streckad, räknas som rivning i Mängder'),
      question: t('phase.whichPartDemolish', 'Vad ska rivas?'),
    },
    {
      phase: 'new',
      label: t('phase.toolbarNew', 'Nytt'),
      hint: current === 'new'
        ? t('phase.toolbarNewOff', 'Nytt. Klicka för att göra den befintlig igen')
        : t('phase.toolbarNewHint', 'Nytt: byggs nu, ritas svart'),
      question: t('phase.whichPartNew', 'Vad är nytt?'),
    },
  ];
  return (
    <>
      <div className="mx-0.5 h-5 w-px bg-gray-200" />
      {items.map(({ phase, label, hint, question }) => {
        const pressed = current === phase;
        const button = (
          <button
            key={phase}
            type="button"
            className={`${TOGGLE_CLASS} ${pressed ? 'bg-gray-100 text-gray-900 ring-1 ring-gray-300' : 'text-gray-600'}`}
            aria-pressed={pressed}
            title={hint}
            data-testid={`toolbar-phase-${phase}`}
            onClick={split && !pressed ? undefined : () => toggle(phase)}
          >
            {pressed && <Check className="mr-1 h-3.5 w-3.5" />}
            {label}
          </button>
        );
        if (!split || pressed) return button;
        return (
          <DropdownMenu key={phase}>
            <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
            <DropdownMenuContent align="center" className="w-64" data-testid={`toolbar-phase-${phase}-parts`}>
              <DropdownMenuLabel className="text-xs font-normal text-gray-500">{question}</DropdownMenuLabel>
              {split.parts.map((part) => (
                <DropdownMenuItem
                  key={`${part.t0}-${part.t1}`}
                  data-testid={`toolbar-phase-part-${part.room?.id ?? part.t0}`}
                  onClick={() => applyPhaseToPart(split.wall.id, part, phase)}
                >
                  {t('phase.onlyPart', 'Bara biten mot {{room}} (väggen delas)', { room: partRoom(part, t) })}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem data-testid="toolbar-phase-whole" onClick={() => toggle(phase)}>
                {t('phase.wholeWall', 'Hela väggen')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      })}
    </>
  );
}

/**
 * The rows for the right-click menu, the current one ticked. `part` is the
 * stretch of a long wall under the pointer: then Rivs and Nytt come twice,
 * for that piece and for the whole wall.
 */
export function PhaseMenuItems({
  shapes,
  part,
  itemClass,
  onDone,
}: {
  shapes: FloorMapShape[];
  part?: WallSpan | null;
  itemClass: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const phaseable = shapes.filter(isPhaseable);
  if (!phaseable.length) return null;
  const current = commonPhase(phaseable);
  const wall = part && phaseable.length === 1 && phaseable[0].type === 'wall' ? phaseable[0] : null;
  const room = part ? partRoom(part, t) : '';
  const rows: { key: string; phase: Phase; label: string; piece?: boolean }[] = wall
    ? [
        { key: 'demolish-part', phase: 'demolish', piece: true, label: t('phase.menuDemolishPart', 'Rivs: bara biten mot {{room}} (väggen delas)', { room }) },
        { key: 'demolish', phase: 'demolish', label: t('phase.menuDemolishWhole', 'Rivs: hela väggen, ritas streckad') },
        { key: 'new-part', phase: 'new', piece: true, label: t('phase.menuNewPart', 'Nytt: bara biten mot {{room}} (väggen delas)', { room }) },
        { key: 'new', phase: 'new', label: t('phase.menuNewWhole', 'Nytt: hela väggen, ritas svart') },
        { key: 'existing', phase: 'existing', label: t('phase.menuExisting', 'Befintligt: står kvar') },
      ]
    : [
        { key: 'demolish', phase: 'demolish', label: t('phase.menuDemolish', 'Rivs: ritas streckad, räknas som rivning i Mängder') },
        { key: 'new', phase: 'new', label: t('phase.menuNew', 'Nytt: byggs nu, ritas svart') },
        { key: 'existing', phase: 'existing', label: t('phase.menuExisting', 'Befintligt: står kvar') },
      ];
  return (
    <>
      <div className="my-1 h-px bg-gray-100" />
      {rows.map(({ key, phase, label, piece }) => {
        const ticked = !piece && current === phase;
        return (
          <button
            key={key}
            type="button"
            className={itemClass}
            data-testid={`context-phase-${key}`}
            aria-checked={ticked}
            role="menuitemradio"
            onClick={() => {
              if (piece && wall && part) applyPhaseToPart(wall.id, part, phase);
              else if (current !== phase) applyPhase(phaseable, phase);
              onDone();
            }}
          >
            <Check className={`h-4 w-4 shrink-0 ${ticked ? '' : 'invisible'}`} />
            {label}
          </button>
        );
      })}
      <div className="my-1 h-px bg-gray-100" />
    </>
  );
}
