/**
 * Right-click on an object in 3D and in the wall view (one menu, En meny, tre vyer § 5): what the plan's menu offers for objects,
 * nothing a 3D view cannot do. "Markera likadana" from one object (in its
 * room, on the whole plan), the plan's and wall view's "Ordna" for several,
 * the details panel (one object, or all of them at once), and delete.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Focus, ListChecks, RotateCw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from '../editor/state/uiStore';
import { execute } from '../editor/core/commands';
import { similarShapeIds } from '../editor/core/selectSimilar';
import { ArrangeMenuItems } from '../editor/ArrangeMenu';
import { getObjectDef } from '../editor/objects/objectModel';
import { isSizedObject } from '../editor/objects/objectSize';
import { BoardStandButton } from '../editor/objects/BoardStandButton';
import { ShelfBetweenButton } from '../editor/objects/ShelfBetweenButton';
import { TidyUpButton } from '../editor/objects/TidyUpButton';
import { GroupButton } from '../editor/objects/GroupButton';
import { AppearanceMenu } from '../editor/objects/AppearanceMenu';
import { isolateOffer, showOnly, showOnlyLabel } from './isolate';

const ITEM_CLASS =
  'flex w-full items-center gap-2 whitespace-nowrap rounded-md px-2 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-40';
const WIDTH = 300;

interface Props {
  x: number;
  y: number;
  onClose: () => void;
}

export function ObjectMenu3D({ x, y, onClose }: Props) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const shapes = useFloorMapStore((s) => s.shapes);
  const ids = useFloorMapStore((s) => s.selectedShapeIds);
  const selected = useMemo(() => shapes.filter((s) => ids.includes(s.id) && !s.locked), [shapes, ids]);
  const single = selected.length === 1 ? selected[0] : null;
  const isolated = useEditorUiStore((s) => s.isolatedGroupId);
  const offer = useMemo(() => isolateOffer(selected, shapes), [selected, shapes]);

  const similar = useMemo(() => {
    if (!single) return null;
    const planId = useFloorMapStore.getState().currentPlanId;
    const inPlan = similarShapeIds(single, shapes, planId, 'plan');
    if (inPlan.length < 2) return null;
    return { inRoom: similarShapeIds(single, shapes, planId, 'room'), inPlan };
  }, [single, shapes]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Esc closes the menu and nothing else: the scene's Esc would let go of the selection or the möbelvy too.
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  if (!selected.length) return null;
  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };
  const store = useFloorMapStore.getState;
  const def = single ? getObjectDef(single) : undefined;
  const title = single
    ? single.name?.trim() || (def ? t(def.nameKey, def.name) : t('contextMenu.selection', 'Markering'))
    : t('contextMenu.selectionCount', '{{count}} markerade', { count: selected.length });
  const allSized = selected.every(isSizedObject);
  const top = Math.max(8, Math.min(y, window.innerHeight - 360));

  return (
    <div
      ref={ref}
      data-testid="3d-object-menu"
      className="fixed z-[120] overflow-y-auto rounded-lg border bg-white p-1 shadow-xl"
      style={{ left: Math.min(x, window.innerWidth - WIDTH - 8), top, width: WIDTH, maxHeight: window.innerHeight - top - 8 }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <p className="truncate px-2 pb-0.5 pt-1 text-[10px] font-medium uppercase tracking-wide text-gray-400">{title}</p>
      {/* Utseende first, as in every view (En meny, tre vyer, 2 dec). */}
      <AppearanceMenu
        selected={selected}
        onMore={run(() => {
          const ui = useEditorUiStore.getState();
          if (single) ui.setObjectDetailsId(single.id);
          else ui.setMultiDetailsOpen(true);
        })}
      />
      <div className="my-1 border-t border-gray-100" />
      {similar && similar.inRoom.length > 1 && (
        <button className={ITEM_CLASS} data-testid="3d-select-similar-room" onClick={run(() => store().setSelectedShapeIds(similar.inRoom))}>
          <ListChecks className="h-4 w-4" />
          {t('contextMenu.selectSimilarRoom', 'Markera alla likadana i rummet ({{count}})', { count: similar.inRoom.length })}
        </button>
      )}
      {similar && similar.inPlan.length > similar.inRoom.length && (
        <button className={ITEM_CLASS} data-testid="3d-select-similar-plan" onClick={run(() => store().setSelectedShapeIds(similar.inPlan))}>
          <ListChecks className="h-4 w-4" />
          {t('contextMenu.selectSimilarPlan', 'Markera alla likadana på planen ({{count}})', { count: similar.inPlan.length })}
        </button>
      )}
      {/* Turn it in 3D too (Carl 30 nov: "vridas på och vändas, även från 3d-läget"): as the plan's row does. */}
      <button className={ITEM_CLASS} data-testid="3d-menu-rotate" onClick={run(() => execute('selection.rotate', { ids: selected.map((s) => s.id) }))}>
        <RotateCw className="h-4 w-4" />
        {t('floormap.selection.rotate90', 'Rotera 90°')}
      </button>
      <BoardStandButton selected={selected} className={ITEM_CLASS} onDone={onClose} />
      <ShelfBetweenButton selected={selected} className={ITEM_CLASS} onDone={onClose} />
      <TidyUpButton selected={selected} className={ITEM_CLASS} onDone={onClose} />
      {offer && !isolated && (
        <button
          className={ITEM_CLASS}
          data-testid="show-only"
          onClick={run(() => showOnly(selected.map((s) => s.id), t('floormap.selection.furnitureName', 'Egen möbel')))}
        >
          <Focus className="h-4 w-4" />
          {showOnlyLabel(offer, t)}
        </button>
      )}
      <GroupButton selected={selected} className={ITEM_CLASS} onDone={onClose} />
      {selected.length > 1 && <ArrangeMenuItems itemClass={ITEM_CLASS} onDone={onClose} />}
      {allSized && (
        <button
          className={ITEM_CLASS}
          data-testid="3d-menu-details"
          onClick={run(() => {
            const ui = useEditorUiStore.getState();
            if (single) ui.setObjectDetailsId(single.id);
            else ui.setMultiDetailsOpen(true);
          })}
        >
          <SlidersHorizontal className="h-4 w-4" />
          {single
            ? t('floormap.3dMenu.details', 'Ändra mått, färg och typ')
            : t('floormap.3dMenu.detailsAll', 'Ändra alla {{count}} på en gång', { count: selected.length })}
          <span className="ml-auto text-[10px] text-gray-400">{t('floormap.3dMenu.doubleClick', 'dubbelklick')}</span>
        </button>
      )}
      <button
        className={`${ITEM_CLASS} text-red-600 hover:bg-red-50`}
        data-testid="3d-menu-delete"
        onClick={run(() => {
          execute('shape.delete', { ids: selected.map((s) => s.id) });
          store().clearSelection();
        })}
      >
        <Trash2 className="h-4 w-4" />
        {t('contextMenu.delete', 'Radera')}
        <span className="ml-auto text-[10px] uppercase text-gray-400">⌫</span>
      </button>
    </div>
  );
}
