/**
 * "Markera hela kedjan" (Carl 27 okt, CLAUDE.md "Väggmodellen"): one selected wall that
 * hangs on from others end on end offers its whole chain, so a run drawn in pieces is
 * painted, given a height or moved as one. A double-click still opens Väggdetaljer, the
 * way to the wall view people already know (27 okt: the chain on double-click took it away).
 */

import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Spline } from 'lucide-react';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { useEditorUiStore } from './state/uiStore';
import { wallChain } from './geometry/wallChain';

/** The chain one selected wall belongs to, when it is more than the wall itself. */
export function chainOf(selected: FloorMapShape[], shapes: FloorMapShape[], planId: string | null): string[] | null {
  if (selected.length !== 1 || selected[0].type !== 'wall') return null;
  const chain = wallChain(selected[0].id, shapes, planId);
  return chain.length > 1 ? chain : null;
}

export function selectChain(chain: string[]): void {
  useFloorMapStore.getState().setSelectedShapeIds(chain);
  useEditorUiStore.getState().setWallDetailsId(null);
}

export const chainLabel = (chain: string[], t: TFunction) =>
  t('floormap.wallChain.button', 'Markera hela kedjan ({{count}} väggar)', { count: chain.length });

export function SelectChainAction({ wall }: { wall: FloorMapShape }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const chain = chainOf([wall], shapes, planId);
  // Said, not hidden (blind review 1 nov: looked for on the kitchen wall, nothing said why it was not there).
  if (!chain) return <ChainMissing />;
  return (
    <button
      type="button"
      onClick={() => selectChain(chain)}
      className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
      title={t('floormap.wallChain.hint', 'Markerar väggarna som hänger ihop ände mot ände, så du kan färga, ge höjd eller flytta dem i ett. Kedjan stannar där tre väggar möts.')}
      data-testid="select-wall-chain"
    >
      <Spline className="h-3.5 w-3.5" />
      {chainLabel(chain, t)}
    </button>
  );
}

/** Why there is no chain: the wall meets no other end on end, or stops where three meet. */
export function ChainMissing() {
  const { t } = useTranslation();
  return (
    <p className="px-2 py-1.5 text-[11px] leading-snug text-gray-400" data-testid="wall-chain-missing">
      {t('floormap.wallChain.none', 'Ingen kedja: väggen fortsätter inte ände mot ände i en annan (kedjan stannar där tre väggar möts).')}
    </p>
  );
}
