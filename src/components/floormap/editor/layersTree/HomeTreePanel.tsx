/**
 * Lager: the home as a tree, docked at the left of the plan while Objektdetaljer stands at the
 * right (BACKLOG layer-hierarchy-and-object-lineage-2026-10-22; Carl 22 okt: "granska både
 * hierarkiskt lager för ytor och objekt samtidigt som jag kan se deras objektsdetaljer").
 *
 * One selection, two views: a click on a row marks the thing on the plan, opens its details on the
 * right and centres it between the docks; a click on the plan folds the tree out to its row. All is
 * folded except the marked thing's branch. The filters at the top are Visning's groups
 * (`planLayers.ts`), the same switches.
 *
 * Desktop only: on a phone the plan is for looking, and the import's review takes this place while
 * it runs (`useLeftDockTakenByReview`).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import { useLeftDockTakenByReview, useLeftInsetMeter } from '@/lib/sidePanel';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../state/uiStore';
import { hiddenCount, layerGroups, showEverything } from '../layers';
import { PLAN_LAYER_GROUPS, groupState, toggleGroup } from '../planLayers';
import { findNode, homeTree, nodeKeyOf, type HomeNode } from './homeTree';
import { canHide, deleteTargets, deleteWhat, hideWhat } from './treeText';
import { deleteNode, moveToRoom, reorderFurniture, reorderZones, selectNode, setNodeHidden, tr } from './treeActions';
import { useTreeStore } from './treeStore';
import { TreeRow, type RowMenu } from './TreeRow';
import { PlanLayerRows } from './PlanLayerRows';

/** Visning's groups that are things on the plan (Mått and Rityta stay in Visning). */
const FILTERS = PLAN_LAYER_GROUPS.filter((g) => g.onSheets);

const DETAILS_KINDS = new Set(['room', 'floor', 'zone', 'ceiling', 'wall', 'opening', 'object']);

export function HomeTreePanel() {
  const isPhone = useIsMobile();
  const open = useTreeStore((s) => s.open);
  const review = useLeftDockTakenByReview();
  const viewMode = useFloorMapStore((s) => s.viewMode);
  if (!open || isPhone || review || viewMode !== 'floor') return null;
  return <TreeDock />;
}

function TreeDock() {
  const { t } = useTranslation();
  const meter = useLeftInsetMeter();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const planName = useFloorMapStore((s) => s.plans.find((p) => p.id === s.currentPlanId)?.name);
  const settings = useFloorMapStore((s) => s.projectSettings);
  const leftOut = useFloorMapStore((s) => s.plans.find((p) => p.id === s.currentPlanId)?.viewSettings?.sheetsLeftOut);
  const selectedIds = useFloorMapStore((s) => s.selectedShapeIds);
  const zoneId = useEditorUiStore((s) => s.roomPanelZoneId);
  const expanded = useTreeStore((s) => s.expanded);
  const focus = useTreeStore((s) => s.focus);
  const toggle = useTreeStore((s) => s.toggle);
  const listRef = useRef<HTMLDivElement>(null);
  const hint = useTreeStore((s) => s.hint);
  const setHint = useTreeStore((s) => s.setHint);
  // The row a crumb asked for is outlined for a moment.
  const [flashKey, setFlashKey] = useState<string | null>(null);
  useEffect(() => {
    if (!focus) return;
    setFlashKey(focus.key);
    const id = window.setTimeout(() => setFlashKey(null), 1600);
    return () => window.clearTimeout(id);
  }, [focus]);

  const tree = useMemo(() => homeTree(shapes, planId, tr), [shapes, planId]);
  const planGroups = useMemo(
    () => layerGroups(shapes, planId, settings.hiddenObjectCategories, leftOut ?? []).filter((g) => g.kind !== 'category'),
    [shapes, planId, settings.hiddenObjectCategories, leftOut],
  );
  const hidden = hiddenCount(shapes, planId, settings.hiddenObjectCategories);
  const roots = useMemo(() => [...tree.rooms, ...(tree.outside ? [tree.outside] : [])], [tree]);
  const rooms = useMemo(() => tree.rooms.map((r) => ({ id: r.roomShapeId!, label: r.label })), [tree]);

  // The marked thing's row: from the plan, the tree folds out to it (one selection, two views).
  const selectedKey = useMemo(() => {
    if (selectedIds.length !== 1) return null;
    return nodeKeyOf(tree, selectedIds[0], zoneId);
  }, [tree, selectedIds, zoneId]);
  const lastRevealed = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedKey || selectedKey === lastRevealed.current) return;
    lastRevealed.current = selectedKey;
    const node = findNode(roots, (n) => n.key === selectedKey);
    useTreeStore.getState().reveal(selectedKey, node?.kind === 'room');
  }, [selectedKey, roots]);
  useEffect(() => {
    if (!focus) return;
    const frame = requestAnimationFrame(() => {
      const row = listRef.current?.querySelector(`[data-key="${CSS.escape(focus.key)}"]`);
      row?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focus]);

  const onClick = useCallback((node: HomeNode, add: boolean) => {
    lastRevealed.current = node.shapeId && node.kind !== 'floor' && node.kind !== 'ceiling' ? node.key : lastRevealed.current;
    if (node.kind === 'room' && !useTreeStore.getState().expanded.includes(node.key)) useTreeStore.getState().toggle(node.key);
    selectNode(node, { add });
  }, []);
  const onEye = useCallback((node: HomeNode) => setNodeHidden(node, node.hidden !== 'all'), []);
  const onShow = useCallback((node: HomeNode) => selectNode(node, { details: false }), []);
  const onDetails = useCallback((node: HomeNode) => selectNode(node), []);
  const onMove = useCallback((node: HomeNode, roomId: string) => node.shapeId && moveToRoom(node.shapeId, roomId), []);
  const onRemove = useCallback((node: HomeNode) => deleteNode(node), []);

  // Drag: a zone or a loose piece of furniture to another place in its list; a free-standing thing onto a room.
  const [dragging, setDragging] = useState<HomeNode | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const onDragStart = useCallback((node: HomeNode, e: DragEvent) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', node.key);
    setDragging(node);
  }, []);
  const parentKey = (key: string) => key.split('/').slice(0, -1).join('/');
  const canDrop = (target: HomeNode) =>
    !!dragging &&
    dragging.key !== target.key &&
    ((target.kind === 'room' && !!dragging.movable && target.roomShapeId !== dragging.roomShapeId) ||
      (!!dragging.reorder && !!target.reorder && parentKey(target.key) === parentKey(dragging.key)));
  const onDrop = useCallback(
    (target: HomeNode, e: DragEvent) => {
      e.preventDefault();
      setOver(null);
      const from = dragging;
      setDragging(null);
      if (!from || from.key === target.key) return;
      if (target.kind === 'room' && from.movable && from.shapeId && target.roomShapeId && target.roomShapeId !== from.roomShapeId) {
        moveToRoom(from.shapeId, target.roomShapeId);
        return;
      }
      if (!from.reorder || !target.reorder || parentKey(from.key) !== parentKey(target.key)) return;
      const parent = findNode(roots, (n) => n.key === parentKey(from.key));
      if (!parent) return;
      const list = parent.children.filter((c) => c.reorder);
      const order = list.map((c) => c.key).filter((k) => k !== from.key);
      order.splice(order.indexOf(target.key) + (list.findIndex((c) => c.key === from.key) < list.findIndex((c) => c.key === target.key) ? 1 : 0), 0, from.key);
      const byKey = new Map(list.map((c) => [c.key, c]));
      if (from.kind === 'zone' && from.roomShapeId) {
        reorderZones(from.roomShapeId, [...order.map((k) => byKey.get(k)!.zoneId!), ...parent.children.filter((c) => !c.reorder).map((c) => c.zoneId!)]);
      } else {
        reorderFurniture(order.map((k) => byKey.get(k)!.shapeId!));
      }
    },
    [dragging, roots],
  );

  const menuOf = (node: HomeNode): RowMenu => {
    const what = canHide(node) ? hideWhat(node, shapes, tr) : null;
    const removable =
      node.kind === 'zone' || (!!deleteTargets(node)?.length && node.kind !== 'outside') || (node.kind === 'drawing' && !!node.importId);
    return {
      hide: what
        ? node.hidden === 'all'
          ? { label: t('floormap.tree.showWhat', 'Visa {{what}} igen', { what }), title: t('floormap.tree.showWhat', 'Visa {{what}} igen', { what }) }
          : {
              label: t('floormap.tree.hideWhat', 'Dölj {{what}}', { what }),
              title: t('floormap.tree.hideWhatHint', 'Döljer {{what}}. Det räknas fortfarande i mängder och offert.', { what }),
            }
        : undefined,
      details: DETAILS_KINDS.has(node.kind),
      rooms: node.movable ? rooms.filter((r) => r.id !== node.roomShapeId) : undefined,
      remove: removable
        ? node.kind === 'drawing'
          ? t('floormap.tree.removeInRoom', 'Ta bort det bladet gav {{room}}', { room: node.roomName ?? '' })
          : t('floormap.tree.removeWhat', 'Ta bort {{what}}', { what: deleteWhat(node, shapes, tr) })
        : undefined,
    };
  };

  const renderNode = (node: HomeNode, depth: number) => {
    const isOpen = expanded.includes(node.key);
    const marked = node.key === selectedKey || (!!node.shapeId && selectedIds.length > 1 && selectedIds.includes(node.shapeId) && node.kind !== 'floor' && node.kind !== 'ceiling');
    return (
      <div key={node.key} role="group">
        <TreeRow
          node={node}
          depth={depth}
          expanded={isOpen}
          selected={marked}
          menu={menuOf(node)}
          onClick={onClick}
          onToggle={toggle}
          onEye={onEye}
          onShow={onShow}
          onDetails={onDetails}
          onMove={onMove}
          onRemove={onRemove}
          onDragStart={onDragStart}
          onDrop={dragging ? (target, e) => (canDrop(target) ? onDrop(target, e) : setDragging(null)) : undefined}
          dropTarget={!!dragging && over === node.key && canDrop(node)}
          flash={flashKey === node.key}
          onHint={setHint}
        />
        {isOpen && node.children.map((c) => renderNode(c, depth + 1))}
      </div>
    );
  };

  return (
    <aside
      ref={meter}
      className="absolute inset-y-0 left-0 z-[44] flex w-72 flex-col border-r bg-white duration-200 animate-in slide-in-from-left-8 fade-in"
      data-testid="layers-panel"
      aria-label={t('floormap.layers.title', 'Lager')}
      onPointerDown={(e) => e.stopPropagation()}
      onDragOver={(e) => {
        const row = (e.target as HTMLElement).closest('[data-key]');
        setOver(row?.getAttribute('data-key') ?? null);
      }}
      onDragEnd={() => {
        setDragging(null);
        setOver(null);
      }}
    >
      <header className="flex items-center gap-2 border-b px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{t('floormap.layers.title', 'Lager')}</p>
          <p className="truncate text-xs text-gray-900" data-testid="layers-plan-name">{planName ?? t('floormap.tree.thePlan', 'Planen')}</p>
        </div>
        {hidden > 0 && (
          <button
            type="button"
            onClick={showEverything}
            className="shrink-0 rounded px-1.5 py-0.5 text-xs text-primary hover:bg-primary/10"
            title={t('floormap.layers.showAllHint', 'Allt du har dolt syns på planen igen.')}
            data-testid="layers-show-all"
          >
            {t('floormap.layers.showAll', 'Visa allt ({{count}} dolda)', { count: hidden })}
          </button>
        )}
        <button
          type="button"
          onClick={() => useTreeStore.getState().setOpen(false)}
          aria-label={t('common.close', 'Stäng')}
          className="-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100"
          data-testid="layers-close"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      {/* Visning's groups, as filters: the same switches, one tap each. */}
      <div className="flex flex-wrap gap-1 border-b px-3 py-2" role="group" aria-label={t('floormap.tree.filters', 'Visa på planen')}>
        {FILTERS.map((g) => {
          const { on, total } = groupState(settings, g);
          const shown = on > 0;
          return (
            <button
              key={g.id}
              type="button"
              aria-pressed={shown}
              onClick={() => useFloorMapStore.getState().setProjectSettings(toggleGroup(useFloorMapStore.getState().projectSettings, g))}
              className={cn(
                'h-6 rounded-full border px-2 text-[11px] transition-colors',
                shown ? 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50' : 'border-dashed border-gray-300 bg-transparent text-gray-400 line-through hover:text-gray-600',
              )}
              title={shown ? t('floormap.tree.filterHide', 'Klicka = dölj {{name}} på planen', { name: t(g.labelKey, g.label).toLowerCase() }) : t('floormap.tree.filterShow', 'Klicka = visa {{name}} igen', { name: t(g.labelKey, g.label).toLowerCase() })}
              data-testid={`tree-filter-${g.id}`}
            >
              {t(g.labelKey, g.label)}
              {on > 0 && on < total && <span className="ml-1 text-gray-400">{on}/{total}</span>}
            </button>
          );
        })}
      </div>

      <div ref={listRef} role="tree" className="min-h-0 flex-1 overflow-y-auto py-1" data-testid="layers-list">
        {roots.length === 0 && planGroups.length === 0 && (
          <p className="px-3 py-6 text-center text-xs text-gray-400" data-testid="tree-empty">
            {t('floormap.tree.empty', 'Inget på planen än. Rita ett rum, så syns det här.')}
          </p>
        )}
        {roots.map((n) => renderNode(n, 0))}
        <PlanLayerRows groups={planGroups} selectedIds={selectedIds} />
      </div>
      {/* What the eye or bin under the pointer does, before the click (blind review 22 okt: a tooltip never showed). */}
      <p className={cn('min-h-[2.75rem] border-t px-3 py-2 text-[11px] leading-snug', hint ? 'text-gray-700' : 'text-gray-400')} aria-live="polite" data-testid="tree-hint">
        {hint ?? t('floormap.tree.hintIdle', 'Peka på ett öga så står det här vad som döljs. Allt går att ångra.')}
      </p>
    </aside>
  );
}

