/**
 * "Anpassa raderna" under a front's pictures: the front as its rows, top to
 * bottom — a drawer, a row of doors or open, one door or two, a row added or taken
 * away. No heights to type here: a row's height is set by dragging the joint
 * in the wall view (one mechanism per meaning, Carl 2026-10-15).
 */

import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { FrontRow } from '../objectLibrary/grammar/types';
import { Hint } from './panelParts';

export function FrontRowsEditor({ rows, onChange, disabled }: { rows: FrontRow[]; onChange: (rows: FrontRow[]) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  const set = (i: number, patch: Partial<FrontRow>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const chip = (active: boolean) =>
    cn('h-7 rounded-full border px-2.5 text-xs transition-colors', active ? 'border-primary bg-primary text-primary-foreground' : 'border-gray-200 text-gray-700 hover:border-gray-400 hover:bg-gray-50');
  return (
    <div className="mt-2 space-y-1.5" data-testid="front-rows">
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-1.5" data-testid="front-row">
          <span className="w-10 shrink-0 text-[11px] text-gray-500">{t('objectDetails.frontRow', 'Rad {{n}}', { n: i + 1 })}</span>
          <button type="button" className={chip(r.kind === 'drawer')} disabled={disabled} onClick={() => set(i, { kind: 'drawer', doors: undefined })} data-testid={`front-row-${i}-drawer`}>
            {t('objectDetails.frontDrawer', 'Låda')}
          </button>
          <button type="button" className={chip(r.kind === 'doors')} disabled={disabled} onClick={() => set(i, { kind: 'doors' })} data-testid={`front-row-${i}-doors`}>
            {t('objectDetails.frontDoors', 'Luckor')}
          </button>
          <button type="button" className={chip(r.kind === 'open')} disabled={disabled} onClick={() => set(i, { kind: 'open', doors: undefined })} data-testid={`front-row-${i}-open`}>
            {t('objectDetails.frontOpen', 'Öppet')}
          </button>
          {r.kind === 'doors' &&
            [1, 2].map((n) => (
              <button key={n} type="button" className={chip(r.doors === n)} disabled={disabled} onClick={() => set(i, { doors: r.doors === n ? undefined : n })} data-testid={`front-row-${i}-doors-${n}`}>
                {n}
              </button>
            ))}
          {rows.length > 1 && (
            <button
              type="button"
              className="ml-auto flex h-7 w-7 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              disabled={disabled}
              onClick={() => onChange(rows.filter((_, k) => k !== i))}
              aria-label={t('objectDetails.frontRemoveRow', 'Ta bort raden')}
              data-testid={`front-row-${i}-remove`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ))}
      {!disabled && rows.length < 6 && (
        <button
          type="button"
          onClick={() => onChange([...rows, { kind: 'drawer' }])}
          className="flex h-7 items-center gap-1 rounded-md px-1.5 text-xs text-gray-600 hover:bg-gray-50"
          data-testid="front-row-add"
        >
          <Plus className="h-3.5 w-3.5" />
          {t('objectDetails.frontAddRow', 'Lägg till en rad')}
        </button>
      )}
      <Hint text={t('objectDetails.frontRowsHint', 'Höjden på en rad ändrar du i väggvyn: dra linjen mellan två rader.')} testId="object-front-rows-hint" />
    </div>
  );
}
