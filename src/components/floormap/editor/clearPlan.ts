/**
 * "Ta bort allt" that means all (hidden-shapes-survive-delete-all-2026-10-22).
 *
 * Cmd+A takes what can be seen and moved: not what is hidden, locked, or a
 * drawing under the plan. Delete after it used to leave exactly those behind,
 * so Lager kept listing things the plan no longer showed, and the underlay sat
 * there as a white rectangle. Now Delete asks first when the selection is all
 * there is to see (or nothing is selected and only such things are left), and
 * names each sort that would stay. Yes takes everything in one Ångra step.
 */

import { create } from 'zustand';
import { toast } from 'sonner';
import i18n from '@/i18n/config';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from './core/commands';
import { attachEffect, latestStep, transaction, undo } from './core/executor';
import { deleteWithUndo } from './core/deleteWithUndo';

const onPlan = (s: FloorMapShape, planId: string | null) => s.planId === planId || !s.planId;

/** What Cmd+A selects: everything on the plan that can be seen and moved. */
export function selectAllIds(shapes: FloorMapShape[], planId: string | null): string[] {
  return shapes.filter((s) => onPlan(s, planId) && !s.locked && !s.hidden && s.type !== 'image').map((s) => s.id);
}

export interface Leftovers {
  hidden: FloorMapShape[];
  drawings: FloorMapShape[];
  locked: FloorMapShape[];
}

/** What stays on the plan when everything Cmd+A takes is deleted, by sort. */
export function leftovers(shapes: FloorMapShape[], planId: string | null): Leftovers {
  const out: Leftovers = { hidden: [], drawings: [], locked: [] };
  for (const s of shapes) {
    if (!onPlan(s, planId) || s.shapeViewMode === 'elevation') continue;
    if (s.type === 'image') out.drawings.push(s);
    else if (s.hidden) out.hidden.push(s);
    else if (s.locked) out.locked.push(s);
  }
  return out;
}

export const leftoverCount = (l: Leftovers) => l.hidden.length + l.drawings.length + l.locked.length;

/**
 * Whether Delete should ask "Ta bort allt?": the selection is everything that
 * can be seen (or nothing is selected and nothing can be), and something
 * unseen would stay behind.
 */
export function shouldAskClearAll(shapes: FloorMapShape[], planId: string | null, selectedIds: string[]): boolean {
  const unseen = leftoverCount(leftovers(shapes, planId)) > 0;
  const all = selectAllIds(shapes, planId);
  if (selectedIds.length === 0) return unseen && all.length === 0;
  const chosen = new Set(selectedIds);
  if (all.length !== chosen.size || !all.every((id) => chosen.has(id))) return false;
  // Everything selected with rooms among it is "börja om", not "ta bort 5 rum?": the blind review (22 okt)
  // got the room question for 38 things. This question names them all; the rooms stay in the room list.
  return unseen || shapes.some((s) => chosen.has(s.id) && s.type === 'room' && !!s.roomId);
}

interface ClearPlanAsk {
  /** The visible things selected when Delete was pressed (may be none). */
  visibleIds: string[] | null;
  open: (visibleIds: string[]) => void;
  close: () => void;
}

export const useClearPlanAsk = create<ClearPlanAsk>((set) => ({
  visibleIds: null,
  open: (visibleIds) => set({ visibleIds }),
  close: () => set({ visibleIds: null }),
}));

/** Delete pressed: ask when it would leave unseen things behind. Returns whether it asked. */
export function askBeforeDeletingAll(): boolean {
  const store = useFloorMapStore.getState();
  if (!shouldAskClearAll(store.shapes, store.currentPlanId, store.selectedShapeIds)) return false;
  useClearPlanAsk.getState().open([...store.selectedShapeIds]);
  return true;
}

/** "Ta bort allt": every shape on the plan, the unseen too, in one Ångra step. */
export function clearWholePlan(): number {
  const store = useFloorMapStore.getState();
  const planId = store.currentPlanId;
  const all = store.shapes.filter((s) => onPlan(s, planId) && s.shapeViewMode !== 'elevation');
  if (all.length === 0) return 0;
  const label = i18n.t('floormap.clearPlan.step', 'Ta bort allt') as string;
  transaction(label, () => {
    const locked = all.filter((s) => s.locked);
    if (locked.length) execute('shapes.update', { label, changes: locked.map((s) => ({ id: s.id, updates: { locked: undefined } })) });
    // Answered here: the question named what goes, a second dialog about rooms would ask again.
    execute('shape.delete', { ids: all.map((s) => s.id), confirmed: true });
  });
  const step = latestStep();
  const id = toast(i18n.t('floormap.clearPlan.done', 'Planen är tom') as string, {
    action: { label: i18n.t('common.undo', 'Ångra') as string, onClick: () => latestStep() === step && undo() },
  });
  attachEffect({ undo: () => toast.dismiss(id), redo: () => undefined });
  return all.length;
}

/** Lager's "Ta bort" on one drawing under the plan (locked or not), with Ångra. */
export function removeDrawing(id: string): void {
  const shape = useFloorMapStore.getState().shapes.find((s) => s.id === id);
  if (!shape) return;
  const label = i18n.t('floormap.layers.removeDrawingStep', 'Ta bort ritningen') as string;
  transaction(label, () => {
    if (shape.locked) execute('shapes.update', { label, changes: [{ id, updates: { locked: undefined } }] });
    execute('shape.delete', { ids: [id], confirmed: true });
  });
  const step = latestStep();
  const toastId = toast(i18n.t('floormap.layers.drawingRemoved', 'Ritningen under planen är borttagen') as string, {
    action: { label: i18n.t('common.undo', 'Ångra') as string, onClick: () => latestStep() === step && undo() },
  });
  attachEffect({ undo: () => toast.dismiss(toastId), redo: () => undefined });
}

/** "Bara det jag ser": the ordinary delete of what was selected. */
export function deleteOnlyVisible(ids: string[]): void {
  if (ids.length > 0) deleteWithUndo(ids);
}
