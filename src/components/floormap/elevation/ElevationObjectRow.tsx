/**
 * The selected unit's row in the wall view (F215): the module widths a
 * kitchen is built from, one click each, and the way to its details. Before,
 * a cabinet placed here came as 60 cm and the only way to 80 was to find
 * Objektdetaljer by double-clicking. A width click keeps the cabinet on its
 * wall, standing against the corner it was nearest (`objectSizeUpdates`).
 */

import { useTranslation } from 'react-i18next';
import { MoreHorizontal, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { getObjectDef } from '../editor/objects/objectModel';
import { objectSize, objectSizeUpdates } from '../editor/objects/objectSize';
import { useEditorUiStore } from '../editor/state/uiStore';
import { BuiltInHeightField } from './BuiltInHeightField';
import { ShelfLineField } from './ShelfLineField';

/** The widths a kitchen run is drawn in, mm. */
export const ROW_MODULE_WIDTHS = [400, 600, 800] as const;

/** A unit built in modules: kitchen cabinets, wardrobes. */
export function isModuleUnit(shape: FloorMapShape): boolean {
  const def = getObjectDef(shape);
  if (!def) return false;
  return def.grammar?.kind === 'cabinet' || /garderob|skåp|wardrobe|cabinet/i.test(`${shape.name ?? ''} ${def.name}`);
}

/** `onMenu` opens the thing's menu at a point on the screen, as a right-click there (fakta i raden, verb i menyn, 10 dec). */
export function ElevationObjectRow({ shape, disabled, onDelete, onMenu }: { shape: FloorMapShape; disabled?: boolean; onDelete?: () => void; onMenu?: (x: number, y: number) => void }) {
  const { t } = useTranslation();
  const def = getObjectDef(shape);
  const size = objectSize(shape);
  if (!def || !size) return null;
  const width = Math.round(size.width);
  const module = isModuleUnit(shape);

  const setWidth = (mm: number) => {
    const updates = objectSizeUpdates(shape, { width: mm }, useFloorMapStore.getState().shapes);
    if (updates) execute('shape.update', { id: shape.id, updates });
  };

  return (
    <div
      className="absolute left-1/2 top-3 z-30 flex w-max max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center gap-1.5 whitespace-nowrap rounded-lg border bg-white p-1.5 shadow-lg"
      data-testid="elevation-object-row"
    >
      <span className="pl-1 text-xs text-gray-700">{t(def.nameKey, def.name)}</span>
      {module && !disabled && (
        <>
          <span className="text-xs text-gray-400">{t('elevationRow.width', 'Bredd')}</span>
          {ROW_MODULE_WIDTHS.map((w) => (
            <button
              key={w}
              type="button"
              data-testid={`elevation-module-${w}`}
              aria-pressed={width === w}
              title={t('elevationRow.moduleTitle', 'Gör den {{cm}} cm bred. Den står kvar mot hörnet eller grannen den står närmast.', { cm: w / 10 })}
              onClick={() => setWidth(w)}
              className={cn(
                'h-7 rounded-full border px-2.5 text-xs tabular-nums transition-colors',
                width === w
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-gray-200 text-gray-700 hover:border-gray-400 hover:bg-gray-50'
              )}
            >
              {w / 10}
            </button>
          ))}
          <span className="text-xs text-gray-400">cm</span>
          {!(ROW_MODULE_WIDTHS as readonly number[]).includes(width) && (
            <span className="text-xs tabular-nums text-gray-500" data-testid="elevation-object-width">
              {t('elevationRow.now', 'nu {{cm}}', { cm: (width / 10).toLocaleString('sv-SE', { maximumFractionDigits: 1 }) })}
            </span>
          )}
        </>
      )}
      {!disabled && <BuiltInHeightField shape={shape} testId="elevation-builtin-height" />}
      {!disabled && <ShelfLineField shape={shape} />}
      <button
        type="button"
        className="h-7 rounded-md px-2 text-xs text-gray-700 hover:bg-gray-100"
        title={t('elevationRow.detailsTitle', 'Alla mått, fronten, kulören och sockeln. Dubbelklick på skåpet öppnar samma.')}
        data-testid="elevation-object-details"
        onClick={() => useEditorUiStore.getState().setObjectDetailsId(shape.id)}
      >
        {t('objectDetails.openShort', 'Detaljer')}
      </button>
      {/* Visible, not only the Delete key a first-timer does not know (blind review 4 nov). */}
      {!disabled && onDelete && (
        <button
          type="button"
          className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-red-50 hover:text-red-600"
          title={t('elevationRow.deleteTitle', 'Ta bort (Delete). Ångra finns i notisen och i raden till vänster.')}
          aria-label={t('common.delete', 'Ta bort')}
          data-testid="elevation-object-delete"
          onClick={onDelete}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
      {!disabled && onMenu && (
        <button
          type="button"
          className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900"
          title={t('floormap.3dRow.more', 'Mer (som högerklick)')}
          data-testid="elevation-object-more"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            onMenu(r.left, r.bottom + 4);
          }}
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
