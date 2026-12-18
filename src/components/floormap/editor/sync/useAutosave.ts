/**
 * Autosave for the v2 editor.
 *
 * Committed changes are saved after a short debounce, deletions at once, and
 * whatever is still unsaved when the page is hidden, unloaded or the editor
 * unmounts is flushed. Before this, a reload inside the debounce window
 * silently brought deleted walls back.
 *
 * Saves are serialised: `saveShapesForPlan` upserts and then deletes every row
 * not in the snapshot it was given, so two overlapping saves could let the
 * older one delete what the newer one just added.
 */

import { useCallback, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useFloorMapStore } from '../../store';
import { FloorMapShape } from '../../types';
import { keepPlanOffline, saveShapesForPlan } from '../../utils/plans';
import { isOnline } from '../../utils/localStorage';
import { useEditorUiStore } from '../state/uiStore';
import { flushShapesWithKeepalive } from './keepaliveFlush';
import { canRedo } from '../core/executor';

/**
 * The store can hold another plan's shapes for a moment around a plan switch.
 * A save writes every shape it is given INTO the plan (and deletes the plan's
 * rows it was not given), so it must only ever see that plan's own shapes —
 * otherwise a switch moves the old plan's drawing into the new one.
 */
const ofPlan = (shapes: FloorMapShape[], planId: string) => shapes.filter((s) => !s.planId || s.planId === planId);

/**
 * A plan Ångra has emptied while Gör om still holds the drawing is not saved
 * as empty: one slip of the keys after Ångra ×10 used to store a blank plan
 * over the real one (Code varv 4, F410). The database keeps the last drawing
 * until she draws something new (then empty is what she meant) or Gör om.
 */
export function holdEmptyAfterUndo(planShapes: FloorMapShape[], redoAvailable: boolean): boolean {
  return redoAvailable && planShapes.length === 0;
}

const AUTOSAVE_DEBOUNCE_MS = 2500;
/** A refused save is tried again on its own, not only at the next edit. */
const RETRY_AFTER_FAILURE_MS = 10000;

interface Snapshot {
  planId: string;
  shapes: FloorMapShape[];
}

interface AutosaveOptions {
  enabled: boolean;
  onFailure: () => void;
}

export function useAutosave({ enabled, onFailure }: AutosaveOptions): () => Promise<boolean> {
  const dirtyCounter = useEditorUiStore((s) => s.dirtyCounter);
  const dirtyUrgent = useEditorUiStore((s) => s.dirtyUrgent);

  const pendingRef = useRef(false);
  /** Bumped on plan switch so a timer armed for the old plan never fires. */
  const planGenerationRef = useRef(0);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const queuedRef = useRef<Promise<boolean> | null>(null);
  const onFailureRef = useRef(onFailure);
  onFailureRef.current = onFailure;
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef<() => Promise<boolean>>(() => Promise.resolve(true));

  const runSave = useCallback(async (snapshot?: Snapshot): Promise<boolean> => {
    const { currentPlanId, shapes } = useFloorMapStore.getState();
    const planId = snapshot?.planId ?? currentPlanId;
    if (!planId) return false;
    pendingRef.current = false;
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    const ui = useEditorUiStore.getState();
    const wasFailing = ui.saveState === 'failed';
    ui.setSaveState('saving');
    const ok = await saveShapesForPlan(planId, ofPlan(snapshot?.shapes ?? shapes, planId));
    if (!ok) {
      pendingRef.current = true;
      useEditorUiStore.getState().setSaveState('failed');
      // Once per failing streak: the status line keeps saying it after that.
      if (!wasFailing) onFailureRef.current();
      retryTimerRef.current = setTimeout(() => void saveRef.current(), RETRY_AFTER_FAILURE_MS);
    } else if (!isOnline()) {
      // Kept in this browser, not in the project: it still waits, and the `online` listener below sends it.
      pendingRef.current = true;
      useEditorUiStore.getState().setSaveState('offline');
    } else {
      useEditorUiStore.getState().setSaveState(pendingRef.current ? 'pending' : 'saved');
    }
    return ok;
  }, []);

  const save = useCallback(
    (snapshot?: Snapshot): Promise<boolean> => {
      if (inFlightRef.current) {
        // A snapshot (plan switch) cannot wait: by then the store holds the
        // next plan. Anything else joins one follow-up save that reads fresh state.
        if (snapshot) {
          const chained = inFlightRef.current.then(() => runSave(snapshot));
          return chained;
        }
        if (!queuedRef.current) {
          queuedRef.current = inFlightRef.current.then(() => {
            queuedRef.current = null;
            return save();
          });
        }
        return queuedRef.current;
      }
      const run = runSave(snapshot).finally(() => {
        inFlightRef.current = null;
      });
      inFlightRef.current = run;
      return run;
    },
    [runSave]
  );
  saveRef.current = () => save();

  // Debounced save on committed changes; destructive ones skip the wait.
  useEffect(() => {
    if (!enabled || dirtyCounter === 0) return;
    pendingRef.current = true;
    const showing = useEditorUiStore.getState().saveState;
    if (showing !== 'failed' && showing !== 'offline') useEditorUiStore.getState().setSaveState('pending');
    const generation = planGenerationRef.current;
    const timer = setTimeout(() => {
      if (generation !== planGenerationRef.current) return;
      const { currentPlanId, shapes } = useFloorMapStore.getState();
      if (currentPlanId && holdEmptyAfterUndo(ofPlan(shapes, currentPlanId), canRedo())) {
        pendingRef.current = false;
        useEditorUiStore.getState().setSaveState('saved');
        return;
      }
      void save();
    }, dirtyUrgent ? 0 : AUTOSAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [dirtyCounter, dirtyUrgent, enabled, save]);

  // The connection is back: what waited in this browser goes to the project.
  useEffect(() => {
    if (!enabled) return;
    const onOnline = () => {
      if (pendingRef.current) void saveRef.current();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [enabled]);

  // Switching plan with unsaved edits: save them to the plan they belong to,
  // before the next plan's shapes replace them in the store.
  useEffect(() => {
    if (!enabled) return;
    return useFloorMapStore.subscribe((state, prev) => {
      if (state.currentPlanId === prev.currentPlanId) return;
      planGenerationRef.current += 1;
      if (!prev.currentPlanId || !pendingRef.current) return;
      pendingRef.current = false;
      void save({ planId: prev.currentPlanId, shapes: prev.shapes });
    });
  }, [enabled, save]);

  // Leaving the editor inside the debounce window (another tab in the app).
  useEffect(
    () => () => {
      if (!pendingRef.current) return;
      const { currentPlanId, shapes } = useFloorMapStore.getState();
      if (currentPlanId && holdEmptyAfterUndo(ofPlan(shapes, currentPlanId), canRedo())) return;
      void save();
    },
    [save]
  );

  // The keepalive flush needs a token synchronously while the page unloads.
  const accessTokenRef = useRef<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    void supabase.auth.getSession().then(({ data }) => {
      accessTokenRef.current = data.session?.access_token ?? null;
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      accessTokenRef.current = session?.access_token ?? null;
    });
    return () => data.subscription.unsubscribe();
  }, [enabled]);

  // Page hidden or unloading with unsaved (or still-sending) changes: a normal
  // request is cancelled with the page, a keepalive one is not.
  useEffect(() => {
    if (!enabled) return;
    let flushedAt = -1;
    const flush = () => {
      if (!pendingRef.current && !inFlightRef.current) return;
      const { currentPlanId, currentProjectId, shapes } = useFloorMapStore.getState();
      const counter = useEditorUiStore.getState().dirtyCounter;
      const token = accessTokenRef.current;
      if (!currentPlanId || flushedAt === counter) return;
      if (holdEmptyAfterUndo(ofPlan(shapes, currentPlanId), canRedo())) return;
      // No connection to flush over: the last seconds' edits wait in this browser with the rest.
      if (!isOnline()) {
        flushedAt = counter;
        keepPlanOffline(currentPlanId, ofPlan(shapes, currentPlanId));
        return;
      }
      if (!token) return;
      flushedAt = counter;
      flushShapesWithKeepalive({
        planId: currentPlanId,
        projectId: currentProjectId,
        accessToken: token,
        shapes: ofPlan(shapes, currentPlanId),
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
    };
  }, [enabled]);

  // Leaving while the database keeps refusing the drawing: the keepalive
  // flush would be refused the same way, so ask before the work is lost.
  useEffect(() => {
    if (!enabled) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (useEditorUiStore.getState().saveState !== 'failed') return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      useEditorUiStore.getState().setSaveState('saved');
    };
  }, [enabled]);

  return useCallback(() => save(), [save]);
}
