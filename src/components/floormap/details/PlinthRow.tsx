/**
 * Sockel in Utseende, for one unit or several. The body stands ON the plinth
 * (Carl 2026-10-21), so a new plinth lifts the unit and the worktop on it.
 * A kitchen wall has one plinth height, so the pick goes to every unit of the
 * row and the wall the selection belongs to (and lifts the sink and hob on
 * them), in one undo step, and the line under the chips says how high the
 * unit and the worktop end up (elevation/plinthRow.ts).
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { transaction } from '../editor/core/executor';
import { objectGrammarContext } from '../editor/objects/objectModel';
import { objectSize } from '../editor/objects/objectSize';
import { hasPlinthChoice, plinthRowPatches, plinthTargets } from '../elevation/plinthRow';
import { useWorktopGroup } from '../editor/render/WorktopsPlan';
import { worktopOf, worktopThickness } from '../elevation/worktops';
import { plinthHeight, PLINTH_CHOICES } from '../objectLibrary/grammar/rules';
import type { FloorMapShape } from '../types';
import { Choice } from './panelParts';

const cm = (mm: number) => (Math.round(mm / 10) === mm / 10 ? String(mm / 10) : (mm / 10).toLocaleString('sv-SE', { maximumFractionDigits: 1 }));

export function PlinthRow({ ids, disabled, testPrefix, onPicked }: { ids: string[]; disabled?: boolean; testPrefix: string; onPicked?: () => void }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const pieces = useWorktopGroup(ids);
  const rowIds = useMemo(() => [...new Set(pieces.flatMap((p) => p.groupIds))], [pieces]);
  const selected = ids.map((id) => shapes.find((s) => s.id === id)).filter((s): s is FloorMapShape => !!s);
  if (!selected.length || !selected.every(hasPlinthChoice)) return null;

  const heights = selected.map((s) => plinthHeight(objectGrammarContext(s)));
  // A row saved before "Ben" meant legs (plinthMM 0, no legsMM) stands right on the floor: no chip is its choice.
  const onFloor = selected.map((s) => { const c = objectGrammarContext(s); return c.plinthMM === 0 && !c.legsMM; });
  const value = onFloor.some(Boolean) ? null : heights.every((h) => h === heights[0]) ? String(heights[0]) : null;
  const legsMM = objectGrammarContext(selected[0]).legsMM ?? 0;
  const targets = plinthTargets(ids, rowIds, shapes);
  const first = selected[0];
  const unitH = objectSize(first)?.height ?? 0;
  const worktop = worktopOf(first.metadata);
  const sameHeight = selected.every((s) => objectSize(s)?.height === unitH);

  const pick = (mm: string) => {
    transaction(t('multiDetails.undoLook', 'Ändra utseende'), () => {
      for (const { id, updates } of plinthRowPatches(targets, Number(mm), useFloorMapStore.getState().shapes)) {
        execute('shape.update', { id, updates });
      }
    });
    onPicked?.();
  };

  const stands = onFloor.every(Boolean)
    ? t('objectDetails.plinthOnFloor', 'Skåpet står direkt på golvet och är {{unit}} cm högt. Ben ställer det på ben lika höga som en sockel.', { unit: cm(unitH) })
    : value === '0'
      ? t('objectDetails.plinthOnLegsHeight', 'Skåpet står på {{legs}} cm höga ben och är {{unit}} cm högt med benen.', { unit: cm(unitH), legs: cm(legsMM) })
      : t('objectDetails.plinthOnPlinth', 'Skåpet står på sockeln och är {{unit}} cm högt med sockeln.', { unit: cm(unitH) });
  const top = worktop?.none ? null : t('objectDetails.plinthWorktopTop', 'Bänkskivans ovansida hamnar {{top}} cm över golvet.', { top: cm(unitH + worktopThickness(worktop)) });
  const height = sameHeight && (value !== null || onFloor.every(Boolean)) ? [stands, top].filter(Boolean).join(' ') : null;
  // What else a pick moves: the other units along the wall, and what rests on the worktop (sink, hob).
  const riders = plinthRowPatches(targets, heights[0] === 200 ? 100 : 200, shapes).length - targets.length;
  const row = [
    targets.length > selected.length ? t('objectDetails.plinthRow', 'Ändras för alla {{n}} skåp längs väggen.', { n: targets.length }) : null,
    riders > 0 ? t('objectDetails.plinthRiders', 'Diskho och häll på bänkskivan följer med.') : null,
  ].filter(Boolean).join(' ') || null;

  return (
    <>
      <Choice
        label={t('objectDetails.plinth', 'Sockel under skåpen')}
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
