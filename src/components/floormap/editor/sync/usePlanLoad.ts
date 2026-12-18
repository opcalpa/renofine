/**
 * Loads the current plan into the store, in every view.
 *
 * The plan canvas did this alone, so switching drawing while standing in 3D or the wall view changed the name in the
 * top bar and showed an empty scene (Carl 16 dec: "jag såg bara en tom canvas"). The plan calls the hook itself; the
 * other two mount `ViewPlanLoad`. Exactly one view is mounted at a time, so a plan is loaded once.
 */

import { useCallback, useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape } from '../../types';
import { loadPlan, type PlanLoad } from '../../utils/plans';
import { enrichShapesWithRoomData } from '../../utils/roomSurfaceSync';
import { calculateFitToContent, fitPadding } from '../../canvas/utils/fitToContent';
import { instructionsOf, MAX_FREE, SIZES } from '../instructions/callouts';
import { canUndo, resetHistory, settleLoadedRooms } from '../core/executor';
import { migrateShapes } from '../migration/migrateShapes';
import { useEditorUiStore } from '../state/uiStore';
import { openGuestView } from '../proposals/useGuestEdits';
import { clearDemoDraft, isOwnSheet, readDemoDraft, setDemoBaseline, startOwnSheetOver, takeCarriedFromStage } from './demoDraft';
import { drawDraftRooms, type DraftRoomLoop } from './draftRooms';
import { formatWorldAsMm, mmToWorld } from '../core/units';

interface PlanLoadOptions {
  /** The surface the plan is fitted to. */
  containerRef: RefObject<HTMLElement>;
  /** The dirty count once the plan is in: changes the load itself made are nobody's edit. */
  loadDirtyRef: MutableRefObject<number>;
  isReadOnly?: boolean;
  isDemo?: boolean;
  /** The demo's drawing is kept in this browser. */
  keepsDraft?: boolean;
  /** A link visitor who draws a proposal. */
  proposes?: boolean;
  bare?: boolean;
  instructions?: boolean;
}

export function usePlanLoad({ containerRef, loadDirtyRef, isReadOnly, isDemo, keepsDraft = false, proposes, bare, instructions }: PlanLoadOptions): void {
  const { t, i18n } = useTranslation();
  const currentPlanId = useFloorMapStore((s) => s.currentPlanId);
  const isDemoRef = useRef(isDemo);
  isDemoRef.current = isDemo;
  const proposesRef = useRef(proposes);
  proposesRef.current = proposes;
  const keepsDraftRef = useRef(keepsDraft);
  keepsDraftRef.current = keepsDraft;
  const announceDraft = useCallback(
    (savedAt: string, original: FloorMapShape[]) => {
      // She just carried it here from the landing page's scene: nothing to tell her (blind review 4 nov).
      if (takeCarriedFromStage()) return;
      const when = new Date(savedAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' });
      toast.info(t('floormap.draftRestored', 'Din ritning från {{when}} finns kvar.', { when }), {
        // Long enough to find "Börja om" after a reload, guide and all.
        duration: 15000,
        // Throwing the drawing away is never the green button, and never one click (3a's blind review).
        cancel: {
          label: t('floormap.draftStartOver', 'Börja om'),
          onClick: () => {
            toast.warning(t('floormap.draftStartOverAsk', 'Börja om?'), {
              description: t('floormap.draftStartOverLoses', 'Det du ritat försvinner.'),
              duration: 15000,
              action: { label: t('floormap.draftKeep', 'Behåll ritningen'), onClick: () => undefined },
              cancel: {
                label: t('floormap.draftStartOverYes', 'Ja, börja om'),
                onClick: () => {
                  // Her own sheet starts over empty; only the example goes back to the example.
                  const own = isOwnSheet();
                  if (own) startOwnSheetOver();
                  else clearDemoDraft();
                  useFloorMapStore.getState().setShapes(own ? [] : original);
                  resetHistory();
                },
              },
            });
          },
        },
      });
    },
    [t, i18n.language]
  );
  const announceDraftRef = useRef(announceDraft);
  announceDraftRef.current = announceDraft;
  const announceGuideRooms = useCallback(
    (rooms: DraftRoomLoop[]) => {
      const list = rooms
        .map((r) =>
          t('floormap.guideRoomSize', '{{name}} ({{w}} × {{d}} invändigt)', {
            name: r.name,
            w: formatWorldAsMm(mmToWorld(r.widthMm)),
            d: formatWorldAsMm(mmToWorld(r.depthMm)),
          })
        )
        .join(', ');
      // A phone looks, a computer draws: the phone's line does not promise a drag it cannot do (ux-rond 13 nov).
      const phone = window.matchMedia('(max-width: 767px)').matches;
      toast.info(phone
        ? t('floormap.guideRoomsDrawnPhone', 'Här är {{rooms}}, med måtten du skrev. Nyp för att zooma. Rita och ändra gör du på en dator.', { rooms: list })
        : t('floormap.guideRoomsDrawn', 'Här är {{rooms}}, med måtten du skrev. Dra i en vägg för att ändra dem.', { rooms: list }), {
        duration: 12000,
      });
    },
    [t]
  );
  const announceGuideRoomsRef = useRef(announceGuideRooms);
  announceGuideRoomsRef.current = announceGuideRooms;

  // Load shapes for the current plan, then zoom to fit its content so
  // freshly imported plans (AI import lands on a new plan) are visible
  // immediately instead of sitting off-screen.
  useEffect(() => {
    if (!currentPlanId) return;
    // Back from the wall view or 3D, the canvas remounts on a plan the store
    // already holds — and holds newer than the database (autosave lags, the
    // demo never saves). Reloading would bring deleted shapes back and wipe
    // the undo history.
    const held = useFloorMapStore.getState();
    if (held.loadedPlanId === currentPlanId && held.shapes.every((s) => !s.planId || s.planId === currentPlanId)) return;
    let cancelled = false;
    const failedToast = `plan-load-failed-${currentPlanId}`;
    (async () => {
      // An unanswered load is not an empty plan: say so, show nothing as if it were the drawing, and keep asking.
      let load: PlanLoad = await loadPlan(currentPlanId);
      for (let attempt = 0; load.status === 'failed' && !cancelled; attempt += 1) {
        const retryNow: { go: (() => void) | null } = { go: null };
        toast.error(t('floormap.planLoadFailed', 'Kunde inte hämta ritningen'), {
          id: failedToast,
          description: t('floormap.planLoadFailedHint', 'Ritningen finns kvar i projektet. Vi försöker igen.'),
          duration: Infinity,
          action: { label: t('floormap.planLoadRetry', 'Försök igen'), onClick: () => retryNow.go?.() },
        });
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, Math.min(30000, 3000 * 2 ** attempt));
          retryNow.go = () => {
            clearTimeout(timer);
            resolve();
          };
        });
        if (cancelled) break;
        load = await loadPlan(currentPlanId);
      }
      toast.dismiss(failedToast);
      if (cancelled || load.status === 'failed') return;
      const fromDatabase = await enrichShapesWithRoomData(migrateShapes(load.shapes));
      if (cancelled) return;
      if (proposesRef.current) {
        await openGuestView(currentPlanId, fromDatabase);
        if (cancelled) return;
        loadDirtyRef.current = useEditorUiStore.getState().dirtyCounter;
        useFloorMapStore.getState().setLoadedPlanId(currentPlanId);
        const el = containerRef.current;
        const planShapes = useFloorMapStore.getState().shapes.filter((s) => s.planId === currentPlanId || !s.planId);
        const fitted = el && planShapes.length > 0 ? calculateFitToContent(planShapes, el.clientWidth, el.clientHeight, fitPadding()) : null;
        if (fitted) useFloorMapStore.getState().setViewState(fitted);
        return;
      }
      // The demo's visitor gets back what they drew here last time.
      const draft = keepsDraftRef.current ? readDemoDraft(currentPlanId) : null;
      const loaded = draft ? draft.shapes : fromDatabase;

      // The user may have drawn while the plan was still loading (plan id
      // resolves asynchronously on first open). Never wipe those edits —
      // merge them on top of the loaded shapes and adopt them into the plan.
      const store = useFloorMapStore.getState();
      const loadedIds = new Set(loaded.map((s) => s.id));
      // Only shapes that belong to no plan yet or to THIS plan; the previous
      // plan's shapes still in the store are not edits made here.
      const localUnsaved = canUndo()
        ? store.shapes
            .filter((s) => !loadedIds.has(s.id) && (!s.planId || s.planId === currentPlanId))
            .map((s) => (s.planId ? s : { ...s, planId: currentPlanId }))
        : [];
      store.setShapes([...loaded, ...localUnsaved]);
      if (localUnsaved.length === 0) resetHistory();
      // Rooms measured to the old wall centrelines move to the inner faces once.
      if (settleLoadedRooms() && !isReadOnly) useEditorUiStore.getState().markDirty(false);
      // Drawn without a connection last time: it is back on the sheet and goes to the project now.
      if (load.recovered && !isReadOnly) {
        useEditorUiStore.getState().markDirty(false);
        toast.info(t('floormap.offlineEditsBack', 'Det du ritade utan nät finns kvar och sparas nu.'));
      }
      // Changes the load itself made are not the guest's.
      loadDirtyRef.current = useEditorUiStore.getState().dirtyCounter;
      // Settled, so the load's own corrections don't count as the visitor's.
      if (isDemoRef.current) {
        const settled = useFloorMapStore.getState().shapes.filter((s) => loadedIds.has(s.id));
        setDemoBaseline(draft?.baseline ?? (draft ? fromDatabase : settled));
      }
      store.setLoadedPlanId(currentPlanId);
      // The rooms she described in the guide, drawn for her on her own sheet (F205).
      const fromGuide = draft?.rooms?.length ? drawDraftRooms(draft.rooms) : [];
      if (fromGuide.length > 0) announceGuideRoomsRef.current(fromGuide);
      else if (draft && draft.shapes.length > 0) announceDraftRef.current(draft.savedAt, fromDatabase);

      const el = containerRef.current;
      const planShapes = useFloorMapStore.getState().shapes.filter((s) => s.planId === currentPlanId || !s.planId);
      if (el && planShapes.length > 0 && localUnsaved.length === 0) {
        // A phone is for looking at the plan: it fills the narrow width instead of 70 % of it.
        // With the notes in a bare canvas's margin (the landing page's scene), the plan leaves them room: free notes
        // sit on both sides of a centred plan, a numbered list (past MAX_FREE notes) stands to the right of it.
        // No list below InstructionCallouts' own width limit: there the plan keeps the whole canvas.
        const listed = bare && instructions && el.clientWidth >= 2 * SIZES.boxW + 200
          && instructionsOf(planShapes, currentPlanId).length > MAX_FREE;
        const fitted = listed
          ? calculateFitToContent(planShapes, el.clientWidth - SIZES.boxW - 32, el.clientHeight, 0.85)
          : calculateFitToContent(planShapes, el.clientWidth, el.clientHeight, bare && instructions ? 0.5 : fitPadding());
        if (fitted) useFloorMapStore.getState().setViewState(fitted);
      }
    })();
    return () => {
      cancelled = true;
      toast.dismiss(failedToast);
    };
  }, [currentPlanId]);
}
