/**
 * In the bar of two selected walls on one line: "Slå ihop väggarna" (Carl 27 okt, CLAUDE.md
 * "Väggmodellen"). The longer wall stays and grows over both; doors, windows and cabinets on
 * the other move onto it where they stand. Walls of different thickness or height ask which
 * applies, said as the wall it comes from. One Ångra step.
 */

import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { toast } from 'sonner';
import { Combine } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useFloorMapStore } from '../store';
import type { FloorMapShape, LineCoordinates } from '../types';
import { execute } from './core/commands';
import { undo } from './core/executor';
import { mergeConflict, whyNotMergeable } from './geometry/wallMerge';

export interface WallMergeChoice {
  thicknessMM: number;
  heightMM: number;
  /** Which wall the choice comes from, for the words. */
  from: 'longer' | 'shorter';
}

const lengthOf = (w: FloorMapShape) => {
  const c = w.coordinates as LineCoordinates;
  return Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
};

/**
 * The two selected walls, if they can be one: null when not, else the choices to offer
 * (one when they are alike, the longer's and the shorter's when they differ).
 */
export function wallMergeChoices(selected: FloorMapShape[]): WallMergeChoice[] | null {
  if (selected.length !== 2 || whyNotMergeable(selected[0], selected[1])) return null;
  const [longer, shorter] = lengthOf(selected[0]) >= lengthOf(selected[1]) ? selected : [selected[1], selected[0]];
  const conflict = mergeConflict(longer, shorter);
  const of = (w: FloorMapShape, from: WallMergeChoice['from']) => ({ thicknessMM: w.thicknessMM ?? 100, heightMM: w.heightMM ?? 2400, from });
  return conflict.thickness || conflict.height ? [of(longer, 'longer'), of(shorter, 'shorter')] : [of(longer, 'longer')];
}

const mm = (n: number) => n.toLocaleString('sv-SE');

/** A choice in words: "Som den längre: 120 mm tjock, 2 400 mm hög". */
export function choiceLabel(c: WallMergeChoice, t: TFunction): string {
  return c.from === 'longer'
    ? t('floormap.mergeWalls.asLonger', 'Som den längre: {{thickness}} mm tjock, {{height}} mm hög', { thickness: mm(c.thicknessMM), height: mm(c.heightMM) })
    : t('floormap.mergeWalls.asShorter', 'Som den kortare: {{thickness}} mm tjock, {{height}} mm hög', { thickness: mm(c.thicknessMM), height: mm(c.heightMM) });
}

/** Merge as one Ångra step, select the wall that is left, and say so. */
export function mergeSelectedWalls(selected: FloorMapShape[], choice: WallMergeChoice, t: TFunction): void {
  const kept = execute('wall.merge', {
    ids: [selected[0].id, selected[1].id],
    thicknessMM: choice.thicknessMM,
    heightMM: choice.heightMM,
    label: t('floormap.mergeWalls.step', 'Slå ihop väggar'),
  });
  if (!kept) {
    toast.info(t('floormap.mergeWalls.failed', 'Väggarna gick inte att slå ihop, så inget ändrades.'));
    return;
  }
  useFloorMapStore.getState().setSelectedShapeIds([kept]);
  toast.success(t('floormap.mergeWalls.done', 'En vägg nu. Dörrar och fönster står kvar där de var.'), {
    action: { label: t('common.undo', 'Ångra'), onClick: () => undo() },
  });
}

const BUTTON = 'flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900';

export function MergeWallsAction({ walls }: { walls: FloorMapShape[] }) {
  const { t } = useTranslation();
  useFloorMapStore((s) => s.shapes);
  const choices = wallMergeChoices(walls);
  if (!choices) return null;
  const label = t('floormap.mergeWalls.button', 'Slå ihop väggarna');
  const hint = t('floormap.mergeWalls.hint', 'Väggarna blir en. Den längre blir kvar, dörrar och fönster på den andra flyttar över dit de står. Ångra tar tillbaka det.');
  if (choices.length === 1) {
    return (
      <button type="button" onClick={() => mergeSelectedWalls(walls, choices[0], t)} className={BUTTON} title={hint} data-testid="merge-walls">
        <Combine className="h-3.5 w-3.5" />
        {label}
      </button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={BUTTON} title={hint} data-testid="merge-walls">
          <Combine className="h-3.5 w-3.5" />
          {label}…
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="text-xs">
        <p className="px-2 py-1 text-[11px] text-gray-500">{t('floormap.mergeWalls.which', 'Väggarna är olika. Vilken ska gälla?')}</p>
        {choices.map((c) => (
          <DropdownMenuItem key={c.from} onSelect={() => mergeSelectedWalls(walls, c, t)} data-testid={`merge-walls-${c.from}`}>
            {choiceLabel(c, t)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
