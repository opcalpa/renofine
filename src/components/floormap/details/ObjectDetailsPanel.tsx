/**
 * Objektdetaljer: one panel for an object, whichever view it was opened from
 * (double-click in the plan, the wall view or 3D). Name, the four
 * measurements, colour and finish, install status for electrical fixtures,
 * and the object's comment thread with photos.
 *
 * Every field commits on blur/Enter as ONE shape.update, so each change is a
 * single undo step and reaches the plan, the wall view and 3D at once. The
 * panel sits beside the canvas (not over it), so the object stays visible
 * while it changes.
 */

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Circle, Copy, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CommentsSection } from '@/components/comments/CommentsSection';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { useEditorUiStore } from '../editor/state/uiStore';
import { getObjectDef, objectColor } from '../editor/objects/objectModel';
import { MIN_OBJECT_MM, isSizedObject, objectSize, objectSizeUpdates, type ObjectSize } from '../editor/objects/objectSize';
import { ObjectFinishInput } from '../editor/objects/ObjectInputs';
import { ObjectPreview } from '../objectLibrary/ObjectLibraryPanel';
import { isElectricalShape } from '../objectLibrary';
import { WALL_PAINT_CHIPS } from '../utils/roomFinish';

/** Standard module widths for kitchen and wardrobe units (mm). */
const MODULE_WIDTHS = [300, 400, 500, 600, 800, 900];

interface ObjectDetailsPanelProps {
  projectId: string;
  /** Guests on the demo cannot save comments or photos. */
  isDemo?: boolean;
  isReadOnly?: boolean;
}

const stopKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
  // Backspace in a field must never delete the object on the canvas.
  e.stopPropagation();
  if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
};

const MmField = ({
  label,
  value,
  min,
  onCommit,
  disabled,
  testId,
}: {
  label: string;
  value: number | null;
  min: number;
  onCommit: (mm: number) => void;
  disabled?: boolean;
  testId: string;
}) => {
  const [text, setText] = useState(value != null ? String(Math.round(value)) : '');
  useEffect(() => setText(value != null ? String(Math.round(value)) : ''), [value]);
  const commit = () => {
    const mm = parseInt(text, 10);
    if (!Number.isFinite(mm) || mm < min) {
      setText(value != null ? String(Math.round(value)) : '');
      return;
    }
    if (mm !== Math.round(value ?? -1)) onCommit(mm);
  };
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-gray-500">{label}</span>
      <span className="relative">
        <input
          type="number"
          inputMode="numeric"
          value={text}
          min={min}
          step={10}
          disabled={disabled || value == null}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={stopKeys}
          onBlur={commit}
          onFocus={(e) => e.currentTarget.select()}
          data-testid={testId}
          className="h-9 w-full rounded-md border bg-white pl-2.5 pr-9 text-sm tabular-nums text-gray-900 transition-shadow focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-gray-50 disabled:text-gray-400"
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">mm</span>
      </span>
    </label>
  );
};

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="border-b px-4 py-3.5">
    <h4 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{title}</h4>
    {children}
  </section>
);

const NameInput = ({ shape, fallback, disabled }: { shape: FloorMapShape; fallback: string; disabled?: boolean }) => {
  const { t } = useTranslation();
  const [name, setName] = useState(shape.name ?? '');
  useEffect(() => setName(shape.name ?? ''), [shape.id, shape.name]);
  const commit = () => {
    const trimmed = name.trim();
    if (trimmed && trimmed !== shape.name) execute('shape.update', { id: shape.id, updates: { name: trimmed } });
    else setName(shape.name ?? '');
  };
  return (
    <input
      value={name}
      placeholder={fallback}
      disabled={disabled}
      onChange={(e) => setName(e.target.value)}
      onKeyDown={stopKeys}
      onBlur={commit}
      aria-label={t('objectDetails.name', 'Namn')}
      data-testid="object-details-name"
      className="-ml-1 w-full truncate rounded px-1 text-base font-semibold text-gray-900 hover:bg-gray-100 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/40"
    />
  );
};

export function ObjectDetailsPanel({ projectId, isDemo, isReadOnly }: ObjectDetailsPanelProps) {
  const { t } = useTranslation();
  const id = useEditorUiStore((s) => s.objectDetailsId);
  const shape = useFloorMapStore((s) => (id ? s.shapes.find((x) => x.id === id) ?? null : null));
  const size = shape ? objectSize(shape) : null;
  const close = () => useEditorUiStore.getState().setObjectDetailsId(null);
  const panelRef = useRef<HTMLElement>(null);

  // The object went away (deleted, undone, plan switched): close.
  useEffect(() => {
    if (id && !shape) close();
  }, [id, shape]);

  // While open, the panel follows the selection to the next object, like an
  // inspector: click the cabinet beside it and its details are already there.
  const selectedIds = useFloorMapStore((s) => s.selectedShapeIds);
  useEffect(() => {
    if (!id || selectedIds.length !== 1 || selectedIds[0] === id) return;
    const next = useFloorMapStore.getState().shapes.find((s) => s.id === selectedIds[0]);
    if (next && isSizedObject(next)) useEditorUiStore.getState().setObjectDetailsId(next.id);
  }, [id, selectedIds]);

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target && panelRef.current?.contains(target) && target.tagName === 'INPUT') return;
      close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id]);

  if (!shape || !size) return null;

  const def = getObjectDef(shape);
  const categoryLabel = def ? t(`objectLibrary.categories.${def.category}`, def.category) : t('objectDetails.object', 'Objekt');
  const fallbackName = def ? t(def.nameKey, def.name) : t('objectDetails.object', 'Objekt');
  const onWall = !!shape.wallRelative?.wallId;
  const isModule = def?.category === 'kitchen' || /garderob|skåp|wardrobe|cabinet/i.test(`${shape.name} ${def?.name}`);
  const disabled = !!isReadOnly;

  const commitSize = (next: Partial<ObjectSize>) => {
    const updates = objectSizeUpdates(shape, next, useFloorMapStore.getState().shapes);
    if (updates) execute('shape.update', { id: shape.id, updates });
  };

  const color = objectColor(shape);
  const setColor = (hex: string | null) => {
    if (color === hex) return;
    execute('shape.update', { id: shape.id, updates: { color: hex ?? 'transparent' } });
  };

  const isElectrical = isElectricalShape(shape);
  const installed = shape.metadata?.installStatus === 'installed';

  return (
    <aside
      ref={panelRef}
      className="relative z-20 flex min-h-0 w-80 shrink-0 flex-col self-stretch border-l bg-white shadow-xl duration-200 animate-in slide-in-from-right-8 fade-in"
      data-testid="object-details-panel"
      aria-label={t('objectDetails.title', 'Objektdetaljer')}
    >
      <header className="flex items-start gap-3 border-b px-4 py-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-gray-50 p-1.5" style={color ? { backgroundColor: `${color}33` } : undefined}>
          {def ? (
            <ObjectPreview definition={def} viewMode="elevation" isSelected={false} />
          ) : (
            <span className="text-lg">📦</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <NameInput shape={shape} fallback={fallbackName} disabled={disabled} />
          <p className="truncate text-xs text-gray-500">
            {categoryLabel}
            {onWall && ` · ${t('objectDetails.onWall', 'mot vägg')}`}
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label={t('common.close', 'Stäng')}
          data-testid="object-details-close"
          className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <Section title={t('objectDetails.size', 'Mått')}>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
            <MmField label={t('objectDetails.width', 'Bredd')} value={size.width} min={MIN_OBJECT_MM} disabled={disabled} testId="object-details-width" onCommit={(width) => commitSize({ width })} />
            <MmField label={t('objectDetails.depth', 'Djup')} value={size.depth} min={MIN_OBJECT_MM} disabled={disabled} testId="object-details-depth" onCommit={(depth) => commitSize({ depth })} />
            <MmField label={t('objectDetails.height', 'Höjd')} value={size.height} min={10} disabled={disabled} testId="object-details-height" onCommit={(height) => commitSize({ height })} />
            <MmField label={t('objectDetails.fromFloor', 'Från golv')} value={size.bottom} min={0} disabled={disabled} testId="object-details-bottom" onCommit={(bottom) => commitSize({ bottom })} />
          </div>
          {isModule && !disabled && (
            <div className="mt-3">
              <p className="mb-1.5 text-[11px] text-gray-500">{t('objectDetails.moduleWidths', 'Standardbredder')}</p>
              <div className="flex flex-wrap gap-1.5">
                {MODULE_WIDTHS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => commitSize({ width: w })}
                    data-testid={`object-details-module-${w}`}
                    className={cn(
                      'h-7 rounded-full border px-2.5 text-xs tabular-nums transition-colors',
                      Math.round(size.width) === w
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-gray-200 text-gray-700 hover:border-gray-400 hover:bg-gray-50',
                    )}
                  >
                    {w / 10}
                  </button>
                ))}
                <span className="self-center text-[11px] text-gray-400">cm</span>
              </div>
            </div>
          )}
        </Section>

        <Section title={t('objectDetails.look', 'Utseende')}>
          <div className="flex flex-wrap gap-1.5">
            {WALL_PAINT_CHIPS.map((c) => (
              <button
                key={c.hex}
                type="button"
                disabled={disabled}
                onClick={() => setColor(color?.toLowerCase() === c.hex ? null : c.hex)}
                title={t(c.labelKey, c.fallback)}
                aria-label={t(c.labelKey, c.fallback)}
                aria-pressed={color?.toLowerCase() === c.hex}
                className={cn(
                  'h-7 w-7 rounded-full border border-black/15 transition-transform hover:scale-110',
                  color?.toLowerCase() === c.hex && 'ring-2 ring-primary ring-offset-2',
                )}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
          <div className="mt-2.5">
            <ObjectFinishInput shape={shape} className="w-full" />
          </div>
        </Section>

        {isElectrical && (
          <Section title={t('objectDetails.status', 'Status')}>
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                execute('shape.update', {
                  id: shape.id,
                  updates: { metadata: { ...shape.metadata, installStatus: installed ? 'planned' : 'installed' } },
                })
              }
              className={cn(
                'flex w-full items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors',
                installed ? 'border-green-200 bg-green-50 text-green-700' : 'text-gray-600 hover:bg-gray-50',
              )}
            >
              {installed ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
              {installed ? t('elevation.installed', 'Installerad') : t('elevation.markInstalled', 'Markera som installerad')}
            </button>
          </Section>
        )}

        <Section title={t('objectDetails.comments', 'Kommentarer och bilder')}>
          {isDemo ? (
            <p className="text-xs text-gray-500">
              {t('objectDetails.commentsNeedAccount', 'Med ett konto kan du skriva kommentarer och spara bilder på varje objekt, till exempel hur spisen ska se ut.')}
            </p>
          ) : (
            <CommentsSection drawingObjectId={shape.id} projectId={projectId} compact />
          )}
        </Section>
      </div>

      {!disabled && (
        <footer className="flex gap-2 border-t px-4 py-3">
          <button
            type="button"
            onClick={() => execute('selection.duplicate', { ids: [shape.id] })}
            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border text-sm text-gray-700 hover:bg-gray-50"
          >
            <Copy className="h-4 w-4" />
            {t('objectDetails.duplicate', 'Duplicera')}
          </button>
          <button
            type="button"
            onClick={() => execute('shape.delete', { ids: [shape.id] })}
            data-testid="object-details-delete"
            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-red-200 text-sm text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
            {t('common.delete', 'Ta bort')}
          </button>
        </footer>
      )}
    </aside>
  );
}
