/**
 * Objektdetaljer for a base unit: is there a worktop on it? The worktop is
 * counted from the cabinets, so this is where one cabinet says "none here" —
 * and where it gets it back — and the way from the plan to Bänkskivedetaljer
 * (on the plan the worktop lies over the cabinets and is not clicked itself).
 */

import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { useEditorUiStore } from '../editor/state/uiStore';
import { useWorktopGroup } from '../editor/render/WorktopsPlan';
import { worktopOf } from '../elevation/worktops';
import { slabSwatchUrl } from '../canvas/utils/slabPattern';
import { Row } from './panelParts';

const mm = (v: number) => Math.round(v).toLocaleString('sv-SE');

export function WorktopRow({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled?: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const pieces = useWorktopGroup([shape.id]);
  const none = !!worktopOf(shape.metadata)?.none;
  if (!none && pieces.length === 0) return null;
  const setNone = (on: boolean) =>
    execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, worktop: on ? { none: true } : undefined } } });
  const button = 'flex h-8 items-center rounded-md border px-2.5 text-xs text-gray-700 hover:bg-gray-50';
  return (
    <Row
      id="object-worktop"
      label={t('worktopDetails.rowLabel', 'Bänkskiva')}
      value={
        none
          ? t('worktopDetails.rowNone', 'ingen')
          : [
              pieces[0].spec?.material ? t(`worktopDetails.materials.${pieces[0].spec.material}`, pieces[0].spec.material) : t('worktopDetails.rowOver', 'över skåpraden'),
              `${pieces.map((p) => mm(p.length)).join(' + ')} mm`,
            ].join(' · ')
      }
      swatch={!none && pieces[0].color ? `url("${slabSwatchUrl(pieces[0].spec?.material, pieces[0].color, 36)}") center / cover, ${pieces[0].color}` : undefined}
      unset={none}
      open={open}
      onToggle={onToggle}
    >
      <div className="flex flex-wrap gap-2">
        {none ? (
          <button type="button" className={button} disabled={disabled} onClick={() => setNone(false)} data-testid="object-worktop-put-back">
            {t('worktopDetails.putBack', 'Lägg tillbaka')}
          </button>
        ) : (
          <>
            <button type="button" className={button} onClick={() => useEditorUiStore.getState().setWorktopDetailsIds(pieces[0].groupIds)} data-testid="object-worktop-open">
              {t('worktopDetails.open', 'Öppna bänkskivan')}
            </button>
            <button type="button" className={button} disabled={disabled} onClick={() => setNone(true)} data-testid="object-worktop-none">
              {t('worktopDetails.noneHere', 'Ingen bänkskiva här')}
            </button>
          </>
        )}
      </div>
    </Row>
  );
}
