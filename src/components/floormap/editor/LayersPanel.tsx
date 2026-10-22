/**
 * Lager: a small list at the top right of the plan that hides and shows parts
 * of it, a group or one thing at a time (BACKLOG planner-layer-list-hide-show).
 * Closed it is one chip; open it is a narrow list with its own scroll. Rows
 * are groups (object categories, text, room boundaries, drawings, imports);
 * a chevron opens a group to its things, where a click selects (Shift adds).
 */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChevronDown, ChevronRight, Eye, EyeOff, Layers, Lock, LockOpen, Plus, Trash2 } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { execute } from './core/commands';
import { transaction, undo } from './core/executor';
import { nameOf, useDrawingHandoff } from './state/drawingHandoff';
import { importsOnPlan } from './importMerge';
import { removeImportFromPlan } from './removeImport';
import { hiddenCount, layerGroups, setHidden, showEverything, type LayerGroup } from './layers';
import { removeDrawing } from './clearPlan';

const OPEN_KEY = 'rf.layersOpen';
const readOpen = () => {
  try {
    return localStorage.getItem(OPEN_KEY) === '1';
  } catch {
    return false;
  }
};
const writeOpen = (open: boolean) => {
  try {
    localStorage.setItem(OPEN_KEY, open ? '1' : '0');
  } catch {
    // ignore
  }
};

export function LayersPanel() {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const hiddenCategories = useFloorMapStore((s) => s.projectSettings.hiddenObjectCategories);
  const selectedIds = useFloorMapStore((s) => s.selectedShapeIds);
  const [open, setOpen] = useState(readOpen);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const leftOut = useFloorMapStore((s) => s.plans.find((p) => p.id === s.currentPlanId)?.viewSettings?.sheetsLeftOut);
  // Folder sheets still waiting in the queue: "väntar på sin tur", not "Lägg in".
  const queuedNames = useDrawingHandoff((s) => s.queue.map(nameOf).join('\n'));
  const groups = useMemo(() => layerGroups(shapes, planId, hiddenCategories, leftOut ?? []), [shapes, planId, hiddenCategories, leftOut]);
  const hasDrawings = groups.some((g) => g.kind === 'import' || g.kind === 'leftOut');
  const hidden = hiddenCount(shapes, planId, hiddenCategories);
  if (groups.length === 0) return null;

  const toggleOpen = () => {
    setOpen((o) => {
      writeOpen(!o);
      return !o;
    });
  };

  const toggleGroup = (g: LayerGroup) => {
    const ids = g.items.map((i) => i.id);
    const store = useFloorMapStore.getState();
    if (g.off || g.mixed) {
      if (g.category && store.projectSettings.hiddenObjectCategories.includes(g.category)) store.toggleObjectCategory(g.category);
      setHidden(ids, false);
    } else if (g.category) {
      store.toggleObjectCategory(g.category);
    } else {
      setHidden(ids, true);
    }
  };

  const removeImport = (importIds: string[], name: string) => {
    const imps = importsOnPlan(useFloorMapStore.getState().shapes, planId).filter((i) => importIds.includes(i.importId));
    if (!imps.length) return;
    const label = t('floormap.imports.removeStep', 'Ta bort ritningen');
    transaction(label, () => imps.forEach((imp) => removeImportFromPlan(imp, label)));
    toast.success(t('floormap.imports.removed', 'Allt från "{{name}}" är borttaget', { name }), {
      action: { label: t('common.undo', 'Ångra'), onClick: () => undo() },
    });
  };

  /**
   * "Lägg in" on a folder's sheet that did not go in: handed again from this session's folder, or
   * from the project's files; a file dropped in an earlier session is asked for again.
   */
  const layIn = (name: string) => {
    const handoff = useDrawingHandoff.getState();
    if (handoff.layInAgain(name)) return;
    const row = leftOut?.find((r) => r.name === name);
    if (row?.path) {
      handoff.hand([{ kind: 'stored', path: row.path, name, isPdf: row.isPdf ?? /\.pdf$/i.test(name), via: 'folder_drop' }]);
      return;
    }
    toast.info(t('floormap.folderImport.pickAgain', 'Välj filen "{{name}}" igen, så läses den in.', { name }));
    handoff.askForDrawing();
  };

  const select = (id: string, add: boolean) => {
    const store = useFloorMapStore.getState();
    store.setSelectedShapeIds(add ? Array.from(new Set([...store.selectedShapeIds, id])) : [id]);
  };

  const toggleLock = (id: string, locked: boolean) =>
    execute('shapes.update', {
      label: locked ? t('floormap.layers.unlockStep', 'Lås upp') : t('floormap.layers.lockStep', 'Lås fast'),
      changes: [{ id, updates: { locked: locked ? undefined : true } }],
    });

  const eye = (off: boolean, mixed: boolean) =>
    off ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className={`h-3.5 w-3.5 ${mixed ? 'opacity-40' : ''}`} />;

  return (
    <div
      className="absolute right-[calc(var(--rf-panel-w,0px)+0.5rem)] top-12 z-30 w-64 rounded-lg border bg-white/95 text-xs shadow-lg backdrop-blur"
      data-testid="layers-panel"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-1.5 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
        <button type="button" onClick={toggleOpen} className="flex items-center gap-1.5 hover:text-gray-900" aria-expanded={open} data-testid="layers-toggle">
          <Layers className="h-3.5 w-3.5" />
          {t('floormap.layers.title', 'Lager')}
        </button>
        {hidden > 0 && (
          <button
            type="button"
            onClick={showEverything}
            className="ml-1 rounded px-1.5 py-0.5 normal-case tracking-normal text-blue-700 hover:bg-blue-50"
            title={t('floormap.layers.showAllHint', 'Allt du har dolt syns på planen igen.')}
            data-testid="layers-show-all"
          >
            {t('floormap.layers.showAll', 'Visa allt ({{count}} dolda)', { count: hidden })}
          </button>
        )}
        <button
          type="button"
          onClick={toggleOpen}
          aria-label={open ? t('legendDock.hide', 'Fäll ihop') : t('legendDock.show', 'Visa')}
          className="ml-auto rounded p-0.5 hover:text-gray-900"
        >
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </button>
      </div>
      {open && (
        <ul className="max-h-[45vh] overflow-y-auto border-t py-1" data-testid="layers-list">
          {groups.map((g) => {
            const isOpen = expanded.has(g.key);
            const canHide = g.items.length > 0;
            return (
              <li
                key={g.key}
                data-testid={g.kind === 'import' ? 'imported-drawing' : g.kind === 'leftOut' ? 'imported-drawing-left-out' : `layer-${g.key}`}
                data-base={g.base ? 'true' : undefined}
              >
                <div className={`group flex items-center gap-1 px-2 hover:bg-gray-50 ${g.kind === 'import' || g.kind === 'leftOut' ? 'min-h-7 py-1' : 'h-7'}`}>
                  <button
                    type="button"
                    onClick={() =>
                      setExpanded((e) => {
                        const next = new Set(e);
                        if (next.has(g.key)) next.delete(g.key);
                        else next.add(g.key);
                        return next;
                      })
                    }
                    disabled={!canHide}
                    className="flex min-w-0 flex-1 items-center gap-1 text-left text-gray-800 disabled:cursor-default"
                    title={canHide ? t('floormap.layers.expandHint', 'Visa vad som ligger i gruppen') : undefined}
                  >
                    {canHide ? (isOpen ? <ChevronDown className="h-3 w-3 shrink-0 text-gray-400" /> : <ChevronRight className="h-3 w-3 shrink-0 text-gray-400" />) : <span className="w-3" />}
                    {/* A drawing's name wraps: a set's sheets share their start ("Furusundsgatan 14-…"), the end tells them apart. */}
                    <span className={`${g.kind === 'import' || g.kind === 'leftOut' ? '[overflow-wrap:anywhere] leading-tight' : 'truncate'} ${g.off || g.kind === 'leftOut' ? 'text-gray-400' : ''} ${g.base ? 'font-medium' : ''}`}>{g.label}</span>
                    <span className="shrink-0 text-gray-400">{g.items.length || ''}</span>
                    {(g.off || g.mixed) && g.items.length > 0 && (
                      <span className="shrink-0 text-[11px] italic text-gray-400" data-testid={`layer-hidden-note-${g.key}`}>
                        {g.off
                          ? t('floormap.layers.groupHidden', 'dold')
                          : t('floormap.layers.someHidden', '{{count}} dolda', { count: g.items.filter((i) => i.hidden).length })}
                      </span>
                    )}
                  </button>
                  {g.kind === 'import' && g.importId && (
                    <button
                      type="button"
                      onClick={() => removeImport(g.importIds ?? [g.importId!], g.label)}
                      className="flex h-6 shrink-0 items-center gap-1 rounded px-1.5 text-red-700 opacity-0 hover:bg-red-50 focus:opacity-100 group-hover:opacity-100"
                      title={t('floormap.imports.removeHint', 'Tar bort väggar, rum, objekt och zoner som ritningen lade in. Golv som sattes på rum du redan hade står kvar.')}
                      data-testid="imported-drawing-remove"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {t('floormap.imports.remove', 'Ta bort allt')}
                    </button>
                  )}
                  {g.layIn && (
                    queuedNames.split('\n').includes(g.layIn) ? (
                      <span className="shrink-0 text-[11px] text-gray-400" data-testid="imported-drawing-waiting">
                        {t('floormap.folderImport.waiting', 'väntar på sin tur')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => layIn(g.layIn!)}
                        className="flex h-6 shrink-0 items-center rounded border px-1.5 text-gray-700 hover:bg-gray-50 hover:text-gray-900"
                        title={t('floormap.folderImport.layInHint', 'Läser in bladet igen, på samma sätt som när mappen lades in')}
                        data-testid="imported-drawing-lay-in"
                      >
                        {t('floormap.folderImport.layIn', 'Lägg in')}
                      </button>
                    )
                  )}
                  {canHide && (
                    <button
                      type="button"
                      onClick={() => toggleGroup(g)}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                      title={
                        g.off || g.mixed
                          ? t('floormap.layers.showGroup', 'Visa allt i gruppen')
                          : g.kind === 'import'
                            ? t('floormap.layers.hideImport', 'Dölj importens inredning, text och ritning. Väggar och rum är planen och syns alltid.')
                            : t('floormap.layers.hideGroup', 'Dölj gruppen. Den räknas fortfarande i mängder och offert.')
                      }
                      aria-pressed={!g.off}
                      data-testid={`layer-eye-${g.key}`}
                    >
                      {eye(g.off, g.mixed)}
                    </button>
                  )}
                </div>
                {g.what && (
                  <p
                    className={`-mt-1 pb-1 pl-6 pr-2 text-[11px] leading-snug ${g.kind === 'leftOut' ? 'text-gray-400' : 'text-gray-500'}`}
                    title={g.what}
                    data-testid="imported-drawing-gave"
                  >
                    {g.what}
                  </p>
                )}
                {isOpen && (
                  <ul className="pb-1">
                    {g.items.map((it) => (
                      <li
                        key={it.id}
                        className={`group/item flex h-6 items-center gap-1 pl-7 pr-2 hover:bg-gray-50 ${selectedIds.includes(it.id) ? 'bg-blue-50' : ''}`}
                      >
                        <button
                          type="button"
                          onClick={(e) => select(it.id, e.shiftKey)}
                          className={`min-w-0 flex-1 truncate text-left ${it.hidden || g.off ? 'text-gray-400' : 'text-gray-700'}`}
                          title={t('floormap.layers.selectHint', 'Klicka = markera på planen (Shift = lägg till)')}
                          data-testid={`layer-item-${it.id}`}
                        >
                          {it.label}
                        </button>
                        {(it.hidden || g.off) && (
                          <span className="shrink-0 text-[11px] italic text-gray-400" data-testid={`layer-item-hidden-${it.id}`}>
                            {t('floormap.layers.itemHidden', 'dold')}
                          </span>
                        )}
                        {g.kind === 'drawings' && (
                          <button
                            type="button"
                            onClick={() => removeDrawing(it.id)}
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-gray-500 opacity-0 hover:bg-red-50 hover:text-red-700 focus:opacity-100 group-hover/item:opacity-100"
                            title={t('floormap.layers.removeDrawingHint', 'Ta bort ritningen under planen. Det du ritat ligger kvar.')}
                            aria-label={t('floormap.layers.removeDrawing', 'Ta bort ritningen')}
                            data-testid={`layer-item-remove-${it.id}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleLock(it.id, it.locked)}
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-gray-500 hover:bg-gray-100 ${it.locked ? '' : 'opacity-0 group-hover/item:opacity-100'}`}
                          title={it.locked ? t('floormap.layers.unlockHint', 'Lås upp så att den går att flytta igen') : t('floormap.layers.lockHint', 'Lås fast så att den inte flyttas av misstag')}
                        >
                          {it.locked ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setHidden([it.id], !it.hidden)}
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-gray-500 hover:bg-gray-100"
                          title={it.hidden ? t('floormap.layers.showOne', 'Visa på planen') : t('floormap.layers.hideOne', 'Dölj på planen')}
                          data-testid={`layer-item-eye-${it.id}`}
                        >
                          {eye(it.hidden, false)}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
          {hasDrawings && (
            <li className="border-t pt-1">
              <button
                type="button"
                onClick={() => useDrawingHandoff.getState().askForDrawing()}
                className="flex h-7 w-full items-center gap-1.5 px-2 text-left text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                title={t('floormap.imports.addSheetHint', 'Läs in en ritning till, eller en hel mapp. Den läggs på planen du har.')}
                data-testid="layers-add-sheet"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('floormap.imports.addSheet', 'Lägg till blad')}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
