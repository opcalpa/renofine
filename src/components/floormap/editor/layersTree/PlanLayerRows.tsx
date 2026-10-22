/**
 * The plan's own rows at the foot of Lager's tree, from the same register as before (`layerGroups`
 * in layers.ts): the drawings that went in (each folds out to what it gave per room, beslut 5), the
 * folder's sheets that did not, the underlay, text and own lines, room boundaries. A drawing row
 * cleans up after an import in one place: "Ta bort det här bladets bidrag" (everything, or one
 * room's part) and "Lägg in igen", each one Ångra step.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChevronDown, ChevronRight, Eye, EyeOff, Lock, LockOpen, MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useFloorMapStore } from '../../store';
import { execute } from '../core/commands';
import { deleteWithUndo } from '../core/deleteWithUndo';
import { nameOf, useDrawingHandoff } from '../state/drawingHandoff';
import { importsOnPlan } from '../importMerge';
import { setHidden, type LayerGroup } from '../layers';
import { removeDrawing } from '../clearPlan';
import { importsInRoom, roomLabel } from './homeTree';
import { centerBetweenDocks, removeImportPart, tr } from './treeActions';
import { useTreeStore } from './treeStore';

interface PlanLayerRowsProps {
  groups: LayerGroup[];
  selectedIds: string[];
}

const ICON_BTN = 'flex h-6 w-6 shrink-0 items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus:opacity-100';

export function PlanLayerRows({ groups, selectedIds }: PlanLayerRowsProps) {
  const { t } = useTranslation();
  const expanded = useTreeStore((s) => s.expanded);
  const toggle = useTreeStore((s) => s.toggle);
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const leftOut = useFloorMapStore((s) => s.plans.find((p) => p.id === s.currentPlanId)?.viewSettings?.sheetsLeftOut);
  const queuedNames = useDrawingHandoff((s) => s.queue.map(nameOf).join('\n'));
  const hasDrawings = groups.some((g) => g.kind === 'import' || g.kind === 'leftOut');
  const setHint = useTreeStore((s) => s.setHint);
  const hintOf = (text: string) => ({ onMouseEnter: () => setHint(text), onMouseLeave: () => setHint(null), onFocus: () => setHint(text), onBlur: () => setHint(null) });

  // What each drawing gave each room: the rows a drawing folds out to.
  const perRoom = useMemo(() => {
    const rooms = shapes.filter((s) => s.type === 'room' && (!planId || !s.planId || s.planId === planId));
    const imps = importsOnPlan(shapes, planId);
    const out = new Map<string, { roomId: string; label: string; count: number }[]>();
    for (const room of rooms) {
      for (const g of importsInRoom(room, imps, shapes, rooms)) {
        out.set(g.imp.importId, [...(out.get(g.imp.importId) ?? []), { roomId: room.id, label: roomLabel(room, tr), count: g.shapeIds.length + g.zones.length + (g.floor ? 1 : 0) }]);
      }
    }
    return out;
  }, [shapes, planId]);

  if (groups.length === 0 && !hasDrawings) return null;

  const toggleGroup = (g: LayerGroup) => {
    const ids = g.items.map((i) => i.id);
    const store = useFloorMapStore.getState();
    if (g.off || g.mixed) {
      if (g.category && store.projectSettings.hiddenObjectCategories.includes(g.category)) store.toggleObjectCategory(g.category);
      setHidden(ids, false);
    } else {
      setHidden(ids, true);
    }
  };

  /** "Lägg in igen": handed again from this session's folder, or from the project's files; otherwise asked for. */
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

  const select = (ids: string[], add = false) => {
    const store = useFloorMapStore.getState();
    const real = ids.filter((id) => store.shapes.some((s) => s.id === id && !s.hidden));
    if (!real.length) return;
    centerBetweenDocks(real, false);
    store.setSelectedShapeIds(add ? Array.from(new Set([...store.selectedShapeIds, ...real])) : real);
  };

  const importName = (importId: string) => importsOnPlan(useFloorMapStore.getState().shapes, planId).find((i) => i.importId === importId)?.name ?? null;

  return (
    <div data-testid="tree-plan-rows">
      <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{t('floormap.tree.drawingsAndMarks', 'Ritningar och underlag')}</p>
      <ul>
        {groups.map((g) => {
          const key = `p/${g.key}`;
          const isImport = g.kind === 'import';
          const rooms = isImport && g.importId ? (g.importIds ?? [g.importId]).flatMap((id) => perRoom.get(id) ?? []) : [];
          const kids = isImport ? rooms.length : g.items.length;
          const isOpen = expanded.includes(key);
          const canHide = g.items.length > 0;
          const file = isImport && g.importId ? importName(g.importId) : null;
          return (
            <li
              key={g.key}
              data-key={key}
              data-testid={isImport ? 'imported-drawing' : g.kind === 'leftOut' ? 'imported-drawing-left-out' : `layer-${g.key}`}
              data-base={g.base ? 'true' : undefined}
            >
              <div className="group/row flex min-h-7 items-center gap-1 py-0.5 pl-1.5 pr-1.5 text-xs hover:bg-gray-50">
                <button
                  type="button"
                  onClick={() => kids > 0 && toggle(key)}
                  className={cn('flex h-5 w-4 shrink-0 items-center justify-center text-gray-400', kids > 0 ? 'hover:text-gray-700' : 'cursor-default')}
                  aria-label={kids > 0 ? (isOpen ? t('legendDock.hide', 'Fäll ihop') : t('floormap.tree.expand', 'Fäll ut')) : undefined}
                  tabIndex={-1}
                >
                  {kids > 0 ? isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" /> : null}
                </button>
                <button
                  type="button"
                  onClick={() => kids > 0 && toggle(key)}
                  className="flex min-w-0 flex-1 items-baseline gap-1.5 text-left text-gray-800"
                  title={kids > 0 ? t('floormap.layers.expandHint', 'Visa vad som ligger i gruppen') : undefined}
                >
                  {/* A drawing's name wraps: a set's sheets share their start, the end tells them apart. */}
                  <span className={cn(isImport || g.kind === 'leftOut' ? '[overflow-wrap:anywhere] leading-tight' : 'truncate', (g.off || g.kind === 'leftOut') && 'text-gray-400', g.base && 'font-medium')}>
                    {g.label}
                  </span>
                  {!isImport && g.items.length > 0 && <span className="shrink-0 tabular-nums text-[11px] text-gray-400">{g.items.length}</span>}
                  {(g.off || g.mixed) && g.items.length > 0 && (
                    <span className="shrink-0 text-[11px] italic text-gray-400" data-testid={`layer-hidden-note-${g.key}`}>
                      {g.off ? t('floormap.layers.groupHidden', 'dold') : t('floormap.layers.someHidden', '{{count}} dolda', { count: g.items.filter((i) => i.hidden).length })}
                    </span>
                  )}
                </button>
                {g.layIn &&
                  (queuedNames.split('\n').includes(g.layIn) ? (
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
                  ))}
                {canHide && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(g)}
                    className={cn(ICON_BTN, !g.off && !g.mixed && 'opacity-0 group-hover/row:opacity-100')}
                    title={
                      g.off || g.mixed
                        ? t('floormap.layers.showGroup', 'Visa allt i gruppen')
                        : isImport
                          ? t('floormap.layers.hideImport', 'Dölj importens inredning, text och ritning. Väggar och rum är planen och syns alltid.')
                          : t('floormap.layers.hideGroup', 'Dölj gruppen. Den räknas fortfarande i mängder och offert.')
                    }
                    aria-pressed={!g.off}
                    data-testid={`layer-eye-${g.key}`}
                  >
                    {g.off ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className={cn('h-3.5 w-3.5', g.mixed && 'opacity-40')} />}
                  </button>
                )}
                {isImport && g.importId && (
                  <button
                    type="button"
                    onClick={() => removeImportPart(g.importId!, null, g.importIds)}
                    {...hintOf(t('floormap.tree.removeSheetHint', 'Tar bort väggar, rum, objekt och zoner som bladet lade in. Golv som sattes på rum du redan hade står kvar. Går att ångra.'))}
                    className={cn(ICON_BTN, 'text-red-700 opacity-0 hover:bg-red-50 hover:text-red-800 group-hover/row:opacity-100')}
                    title={t('floormap.tree.removeSheetHint', 'Tar bort väggar, rum, objekt och zoner som bladet lade in. Golv som sattes på rum du redan hade står kvar. Går att ångra.')}
                    aria-label={t('floormap.tree.removeSheet', 'Ta bort det här bladets bidrag')}
                    data-testid="imported-drawing-remove"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                {(isImport || (g.kind !== 'leftOut' && g.items.length > 0)) && (
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <button type="button" className={cn(ICON_BTN, 'opacity-0 group-hover/row:opacity-100 data-[state=open]:opacity-100')} aria-label={t('floormap.tree.more', 'Mer för {{name}}', { name: g.label })} data-testid="plan-row-more">
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" side="right" className="z-[80] w-64 text-xs">
                      <DropdownMenuItem onSelect={() => select(g.items.map((i) => i.id))}>{t('floormap.tree.showOnPlan', 'Visa på planen')}</DropdownMenuItem>
                      {isImport && file && (
                        <DropdownMenuItem onSelect={() => layIn(file)} data-testid="imported-drawing-again">
                          <span className="whitespace-normal">{t('floormap.tree.layInAgain', 'Lägg in igen (läser bladet en gång till)')}</span>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      {isImport && g.importId ? (
                        <DropdownMenuItem onSelect={() => removeImportPart(g.importId!, null, g.importIds)} className="text-red-700 focus:text-red-700" data-testid="imported-drawing-remove-menu">
                          <span className="whitespace-normal">{t('floormap.tree.removeSheet', 'Ta bort det här bladets bidrag')}</span>
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onSelect={() => deleteWithUndo(g.items.map((i) => i.id))} className="text-red-700 focus:text-red-700" data-testid="plan-row-remove">
                          <span className="whitespace-normal">{t('floormap.tree.removeAllIn', 'Ta bort alla {{count}} i {{name}}', { count: g.items.length, name: g.label.toLowerCase() })}</span>
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
              {g.what && (
                <p className={cn('-mt-0.5 pb-1 pl-7 pr-2 text-[11px] leading-snug', g.kind === 'leftOut' ? 'text-gray-400' : 'text-gray-500')} title={g.what} data-testid="imported-drawing-gave">
                  {g.what}
                </p>
              )}
              {isOpen && isImport && g.importId && (
                <ul className="pb-1" data-testid="imported-drawing-rooms">
                  {rooms.map((r) => (
                    <li key={r.roomId} className="group/item flex h-6 items-center gap-1 pl-7 pr-1.5 text-xs hover:bg-gray-50">
                      <button
                        type="button"
                        onClick={() => useTreeStore.getState().reveal(`r:${r.roomId}/drawings/i:${g.importId}`)}
                        className="min-w-0 flex-1 truncate text-left text-gray-700"
                        title={t('floormap.tree.openRoomHint', 'Klicka = visa rummet i trädet')}
                      >
                        {r.label}
                      </button>
                      <span className="shrink-0 tabular-nums text-[11px] text-gray-400">{r.count}</span>
                      <button
                        type="button"
                        onClick={() => removeImportPart(g.importId!, r.roomId, g.importIds)}
                        {...hintOf(t('floormap.tree.removeInRoomHint', 'Tar bort det bladet gav {{room}}. Går att ångra.', { room: r.label }))}
                        className={cn(ICON_BTN, 'h-5 w-5 text-red-700 opacity-0 hover:bg-red-50 group-hover/item:opacity-100')}
                        title={t('floormap.tree.removeInRoomHint', 'Tar bort det bladet gav {{room}}. Går att ångra.', { room: r.label })}
                        aria-label={t('floormap.tree.removeInRoom', 'Ta bort det bladet gav {{room}}', { room: r.label })}
                        data-testid="imported-drawing-room-remove"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {isOpen && !isImport && (
                <ul className="pb-1">
                  {g.items.map((it) => (
                    <li key={it.id} className={cn('group/item flex h-6 items-center gap-1 pl-7 pr-1.5 text-xs hover:bg-gray-50', selectedIds.includes(it.id) && 'bg-primary/10')}>
                      <button
                        type="button"
                        onClick={(e) => select([it.id], e.shiftKey)}
                        className={cn('min-w-0 flex-1 truncate text-left', it.hidden || g.off ? 'text-gray-400' : 'text-gray-700')}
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
                          {...hintOf(t('floormap.layers.removeDrawingHint', 'Tar bort ritningen under planen. Det du ritat ligger kvar.'))}
                          className={cn(ICON_BTN, 'h-5 w-5 opacity-0 hover:bg-red-50 hover:text-red-700 group-hover/item:opacity-100')}
                          aria-label={t('floormap.layers.removeDrawing', 'Ta bort ritningen')}
                          data-testid={`layer-item-remove-${it.id}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          execute('shapes.update', {
                            label: it.locked ? t('floormap.layers.unlockStep', 'Lås upp') : t('floormap.layers.lockStep', 'Lås fast'),
                            changes: [{ id: it.id, updates: { locked: it.locked ? undefined : true } }],
                          })
                        }
                        className={cn(ICON_BTN, 'h-5 w-5', !it.locked && 'opacity-0 group-hover/item:opacity-100')}
                        title={it.locked ? t('floormap.layers.unlockHint', 'Lås upp så att den går att flytta igen') : t('floormap.layers.lockHint', 'Lås fast så att den inte flyttas av misstag')}
                      >
                        {it.locked ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setHidden([it.id], !it.hidden)}
                        className={cn(ICON_BTN, 'h-5 w-5', !it.hidden && 'opacity-0 group-hover/item:opacity-100')}
                        title={it.hidden ? t('floormap.layers.showOne', 'Visa på planen') : t('floormap.layers.hideOne', 'Dölj på planen')}
                        data-testid={`layer-item-eye-${it.id}`}
                      >
                        {it.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {hasDrawings && (
        <button
          type="button"
          onClick={() => useDrawingHandoff.getState().askForDrawing()}
          className="mt-1 flex h-7 w-full items-center gap-1.5 px-3 text-left text-xs text-gray-600 hover:bg-gray-50 hover:text-gray-900"
          title={t('floormap.imports.addSheetHint', 'Läs in en ritning till, eller en hel mapp. Den läggs på planen du har.')}
          data-testid="layers-add-sheet"
        >
          <Plus className="h-3.5 w-3.5" />
          {t('floormap.imports.addSheet', 'Lägg till blad')}
        </button>
      )}
    </div>
  );
}
