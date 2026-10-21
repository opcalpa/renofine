/**
 * Sockel in Utseende, for one unit or several. The body stands ON the plinth
 * (Carl 2026-10-21), so a new plinth lifts the unit and the worktop on it.
 * A plinth runs under the whole row, so the pick goes to every unit of the
 * row the selection belongs to, in one undo step, and the line under the
 * chips says how high the unit and the worktop end up.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { transaction } from '../editor/core/executor';
import { getObjectDef, objectGrammarContext } from '../editor/objects/objectModel';
import { objectSize, plinthUpdates } from '../editor/objects/objectSize';
import { useWorktopGroup } from '../editor/render/WorktopsPlan';
import { worktopOf, worktopThickness } from '../elevation/worktops';
import { plinthHeight, plinthIsChoice, PLINTH_CHOICES } from '../objectLibrary/grammar/rules';
import type { FloorMapShape } from '../types';
import { Choice } from './panelParts';

const cm = (mm: number) => (Math.round(mm / 10) === mm / 10 ? String(mm / 10) : (mm / 10).toLocaleString('sv-SE', { maximumFractionDigits: 1 }));

function hasPlinthChoice(shape: FloorMapShape): boolean {
  const size = objectSize(shape);
  return plinthIsChoice(getObjectDef(shape)?.grammar, size?.height ?? 0, size?.bottom ?? 0);
}

/** The units a plinth pick goes to: the selection and every unit of its row that stands on a plinth. */
export function plinthRowIds(selected: string[], rowIds: string[], shapes: FloorMapShape[]): string[] {
  const ids = [...new Set([...selected, ...rowIds])];
  return ids.filter((id) => {
    const shape = shapes.find((s) => s.id === id);
    return !!shape && hasPlinthChoice(shape);
  });
}

export function PlinthRow({ ids, disabled, testPrefix }: { ids: string[]; disabled?: boolean; testPrefix: string }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const pieces = useWorktopGroup(ids);
  const rowIds = useMemo(() => [...new Set(pieces.flatMap((p) => p.groupIds))], [pieces]);
  const selected = ids.map((id) => shapes.find((s) => s.id === id)).filter((s): s is FloorMapShape => !!s);
  if (!selected.length || !selected.every(hasPlinthChoice)) return null;

  const heights = selected.map((s) => plinthHeight(objectGrammarContext(s)));
  const value = heights.every((h) => h === heights[0]) ? String(heights[0]) : null;
  const targets = plinthRowIds(ids, rowIds, shapes);
  const first = selected[0];
  const unitH = objectSize(first)?.height ?? 0;
  const worktop = worktopOf(first.metadata);
  const sameHeight = selected.every((s) => objectSize(s)?.height === unitH);

  const pick = (mm: string) =>
    transaction(t('multiDetails.undoLook', 'Ändra utseende'), () => {
      for (const id of targets) {
        const plan = useFloorMapStore.getState().shapes;
        const shape = plan.find((s) => s.id === id);
        if (shape) execute('shape.update', { id, updates: plinthUpdates(shape, Number(mm), plan) });
      }
    });

  const stands = value === '0'
    ? t('objectDetails.plinthOnLegs', 'Skåpet står på ben och är {{unit}} cm högt.', { unit: cm(unitH) })
    : t('objectDetails.plinthOnPlinth', 'Skåpet står på sockeln och är {{unit}} cm högt.', { unit: cm(unitH) });
  const top = worktop?.none ? null : t('objectDetails.plinthWorktopTop', 'Bänkskivans ovansida hamnar {{top}} cm över golvet.', { top: cm(unitH + worktopThickness(worktop)) });
  const height = sameHeight && value !== null ? [stands, top].filter(Boolean).join(' ') : null;
  const row = targets.length > selected.length ? t('objectDetails.plinthRow', 'Ändras för hela skåpraden ({{n}} skåp).', { n: targets.length }) : null;

  return (
    <>
      <Choice
        label={t('objectDetails.plinth', 'Sockel')}
        options={PLINTH_CHOICES.map((mm) => ({ value: String(mm), label: mm ? `${mm / 10} cm` : t('objectDetails.plinthLegs', 'Ben') }))}
        value={value}
        onPick={pick}
        disabled={disabled}
        testPrefix={testPrefix}
      />
      {(height || row) && (
        <p className="mt-1.5 text-[11px] leading-snug text-gray-500" data-testid={`${testPrefix}-hint`}>
          {[height, row].filter(Boolean).join(' ')}
        </p>
      )}
    </>
  );
}
