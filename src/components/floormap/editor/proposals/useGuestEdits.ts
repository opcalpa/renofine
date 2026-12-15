/**
 * The link visitor's edits kept as she draws (beslut-fable-2026-12-15-foresla-andringar § 2): a moment after each change
 * in this browser, and once she chose "Föreslå", in the owner's drawing too. No Skicka step: the owner sees the latest.
 */

import { useEffect, useRef, type MutableRefObject } from 'react';
import { toast } from 'sonner';
import i18n from '@/i18n/config';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape } from '../../types';
import { getShapes, resetHistory, settleLoadedRooms } from '../core/executor';
import { useEditorUiStore } from '../state/uiStore';
import { fetchPlanProposals, savePlanProposal } from '@/services/planProposals';
import type { ShapeEdit } from './shapeEdits';
import { guestEditsNow, guestView, readGuestEdits, setGuestEditsUser, useGuestProposal, withoutRejected, writeGuestEdits } from './guestProposal';
import { supabase } from '@/integrations/supabase/client';

const ofPlan = (shapes: FloorMapShape[], planId: string) => shapes.filter((s) => !s.planId || s.planId === planId);

let sending: Promise<void> = Promise.resolve();
let failedOnce = false;

/** Her edits to the owner, one save at a time, the newest last; answers whether this save reached the owner. */
export function sendGuestEdits(planId: string, edits: ShapeEdit[], author: string): Promise<boolean> {
  const result = sending.then(async () => {
    try {
      await savePlanProposal(planId, edits, author);
      failedOnce = false;
      return true;
    } catch (error) {
      console.error('Saving the proposal failed:', error);
      if (!failedOnce) toast.error(i18n.t('proposals.guest.sendFailed', 'Ändringarna nådde inte fram. De finns kvar här och skickas när du ändrar något igen.'));
      failedOnce = true;
      return false;
    }
  });
  sending = result.then(() => undefined);
  return result;
}

/** The owner's drawing now, settled, with her edits on top; the owner's rejections leave her view. */
export async function openGuestView(planId: string, fromDatabase: FloorMapShape[]): Promise<void> {
  const store = useFloorMapStore.getState();
  store.setShapes(fromDatabase);
  settleLoadedRooms();
  const baseline = ofPlan(getShapes(), planId);
  const { data: session } = await supabase.auth.getSession();
  setGuestEditsUser(session.session?.user.id ?? '');
  let local = readGuestEdits(planId);
  let edits = local?.edits ?? [];
  let proposedAs = local?.proposedAs;
  let rejected: Record<string, string> = {};
  try {
    // RLS gives a visitor her own row only.
    const [own] = await fetchPlanProposals(planId);
    if (own) {
      rejected = own.rejected;
      // The newer of this browser's copy and what she sent from elsewhere: an old copy here never overwrites it.
      if (local && Date.parse(local.savedAt) < Date.parse(own.updatedAt)) local = null;
      if (!local) edits = own.edits;
      proposedAs ??= own.authorName || i18n.t('proposals.guest.someone', 'Någon');
    }
  } catch {
    // Without an answer she sees her own edits, as in this browser.
  }
  const { kept, dropped } = withoutRejected(edits, rejected);
  const view = guestView(baseline, kept);
  useFloorMapStore.getState().setShapes(view);
  resetHistory();
  const { edits: now, count } = guestEditsNow(baseline, ofPlan(view, planId));
  useGuestProposal.getState().set({ planId, baseline, saved: proposedAs ? 'proposed' : 'local', author: proposedAs ?? '', rejectedOnOpen: dropped, count });
  if (dropped > 0 || (local && proposedAs)) writeGuestEdits(planId, now, proposedAs);
  if (proposedAs && local) void sendGuestEdits(planId, now, proposedAs);
}

/** A moment after each change: her edits to this browser, and to the owner once she proposed them. */
export function useGuestEdits(enabled: boolean, loadDirtyRef: MutableRefObject<number>): void {
  const dirtyCounter = useEditorUiStore((s) => s.dirtyCounter);
  const remoteTimer = useRef<number | null>(null);
  useEffect(() => {
    if (!enabled || dirtyCounter <= loadDirtyRef.current) return;
    const timer = window.setTimeout(() => {
      const g = useGuestProposal.getState();
      if (!g.planId) return;
      const { edits, count } = guestEditsNow(g.baseline, ofPlan(useFloorMapStore.getState().shapes, g.planId));
      const proposed = g.saved === 'proposed';
      writeGuestEdits(g.planId, edits, proposed ? g.author : undefined);
      g.set({ count });
      if (!proposed) return;
      if (remoteTimer.current) window.clearTimeout(remoteTimer.current);
      const planId = g.planId;
      remoteTimer.current = window.setTimeout(() => void sendGuestEdits(planId, edits, g.author), 1500);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [enabled, dirtyCounter, loadDirtyRef]);
  useEffect(() => () => {
    if (remoteTimer.current) window.clearTimeout(remoteTimer.current);
  }, []);
}
