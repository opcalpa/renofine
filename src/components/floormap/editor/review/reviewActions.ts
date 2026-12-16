/**
 * What the "Se över ritningen" row does: frame a finding, right it as one Ångra
 * step, right every corner as one, and remember per plan what the person chose to
 * leave as it is (`viewSettings.reviewDismissed`, saved with the plan like fasning).
 */

import i18n from '@/i18n/config';
import { toast } from 'sonner';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape, PlanTidied } from '../../types';
import { updatePlanInDB } from '../../utils/plans';
import { calculateFitToContent } from '../../canvas/utils/fitToContent';
import { execute, transaction } from '../core/commands';
import { joinStepThatAdded, latestStep, savepoint, undo } from '../core/executor';
import { mmToWorld } from '../core/units';
import { slantedWalls, straightRun } from '../geometry/wallStraighten';
import { FIX_ALL_KINDS, inlinePairs, planReview, SMALL_KINDS, type Finding, type FindingKind } from './planReview';
import { fixEffect, floorSnapshot, type FloorSnapshot } from './fixEffect';

const t = (key: string, fallback: string, vars?: Record<string, unknown>) => i18n.t(key, fallback, vars) as string;
/**
 * Ångra in the toast takes back the review's own step, also after the room the corner
 * closed was named (blind review 21 okt: the plain undo took back the naming instead).
 */
const undoStep = (label: string) => ({
  label: t('common.undo', 'Ångra'),
  onClick: () => {
    for (let i = 0; i < MAX_UNDO_REACH; i++) {
      const entry = undo();
      if (!entry || entry.label === label) break;
    }
  },
});
/** Long enough to name the room a closed corner made and still reach Ångra. */
const TOAST_MS = 10_000;
/** Steps the toast's Ångra may reach back over (the naming of the room, at most a couple). */
const MAX_UNDO_REACH = 4;

/** How much of the plan round a corner Visa shows: enough to see which room it closes. */
const CORNER_VIEW_MM = 1500;
/** Rätta alla stops after this many steps, whatever happens (a fix that never settles). */
const MAX_FIX_STEPS = 200;

const onPlanOf = (planId: string | null) => (s: FloorMapShape) => !planId || !s.planId || s.planId === planId;
const wallsOn = (planId: string | null) =>
  useFloorMapStore.getState().shapes.filter((s) => s.type === 'wall' && onPlanOf(planId)(s) && !s.hidden && !s.locked);
const roomAreas = (planId: string | null) =>
  new Map(useFloorMapStore.getState().shapes.filter((s) => s.type === 'room' && onPlanOf(planId)(s) && !s.metadata?.detached).map((s) => [s.id, s.area ?? 0]));
/** A room changed by more than straightening could: 0,3 m² and 3 %, or gone. */
const roomsMoved = (before: Map<string, number>, after: Map<string, number>) =>
  [...before].some(([id, a]) => {
    const b = after.get(id);
    return b === undefined || (Math.abs(b - a) > 0.3 && Math.abs(b - a) > 0.03 * a);
  });

export function dismissedOf(planId: string | null): string[] {
  const { plans } = useFloorMapStore.getState();
  return plans.find((p) => p.id === planId)?.viewSettings?.reviewDismissed ?? [];
}

const canvasSize = () => {
  const canvas = document.querySelector<HTMLElement>('[data-testid="editor-v2-canvas"]');
  return { width: canvas?.clientWidth || window.innerWidth, height: canvas?.clientHeight || window.innerHeight };
};

/** Frame what the finding is about and select it. A corner is framed round its gap, not along both walls. */
export function showFinding(f: Finding): void {
  const store = useFloorMapStore.getState();
  const { width, height } = canvasSize();
  const ends = (f.fix?.changes ?? []).flatMap((c) => {
    const l = c.updates.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
    const was = store.shapes.find((s) => s.id === c.id)?.coordinates as typeof l;
    if (!l || !was) return [];
    // The end that moves is the one whose coordinates differ.
    return l.x1 !== was.x1 || l.y1 !== was.y1 ? [{ x: l.x1 ?? 0, y: l.y1 ?? 0 }] : [{ x: l.x2 ?? 0, y: l.y2 ?? 0 }];
  });
  let view = null;
  if (f.kind === 'corner' && ends.length) {
    const r = mmToWorld(CORNER_VIEW_MM);
    const cx = ends.reduce((s, p) => s + p.x, 0) / ends.length;
    const cy = ends.reduce((s, p) => s + p.y, 0) / ends.length;
    const box = { id: 'review-box', type: 'line', coordinates: { x1: cx - r, y1: cy - r, x2: cx + r, y2: cy + r } } as unknown as FloorMapShape;
    view = calculateFitToContent([box], width, height);
  } else {
    view = calculateFitToContent(store.shapes.filter((s) => f.shapeIds.includes(s.id)), width, height);
  }
  if (view) store.setViewState(view);
  store.setSelectedShapeIds(f.shapeIds);
}

const fixedText = (f: Finding) =>
  f.kind === 'corner'
    ? t('planReview.fixedCorner', 'Hörnet är slutet')
    : f.kind === 'underlay'
      ? t('planReview.fixedUnderlay', 'Bilden under planen är dold')
      : t('planReview.fixed', 'Rättat');

/** The toast's sentence, with what the fix did to the floor after it (F704). */
function withEffect(text: string, before: FloorSnapshot, planId: string | null): string {
  const effect = fixEffect(before, floorSnapshot(useFloorMapStore.getState().shapes, planId), t, i18n.resolvedLanguage ?? 'sv');
  return effect ? `${text.replace(/\.$/, "")}. ${effect}` : text;
}

/** Right one finding: one Ångra step, said in a toast that offers it. */
/**
 * Stand the finding's askew walls straight, run by run, read again after each: a corner one run moves is the next
 * one's end. A run whose rooms change shape is not just askew (two walls crossing, a loop it opens): left as drawn.
 * Call inside a transaction.
 */
function straighten(f: Finding, planId: string | null): { done: Set<string>; stuck: Set<string> } {
  const done = new Set<string>();
  const stuck = new Set<string>();
  for (let i = 0; i < MAX_FIX_STEPS; i++) {
    const walls = wallsOn(planId).filter((w) => !stuck.has(w.id));
    const next = slantedWalls(walls).find((s) => !done.has(s.id) && f.shapeIds.includes(s.id));
    const run = next && straightRun(wallsOn(planId), next.id);
    if (!next || !run) break;
    const before = roomAreas(planId);
    const back = savepoint();
    for (const move of run.moves) execute('junction.move', move);
    if (roomsMoved(before, roomAreas(planId))) {
      back();
      run.ids.forEach((id) => stuck.add(id));
    } else run.ids.forEach((id) => done.add(id));
  }
  return { done, stuck };
}

/**
 * A gap's wall pieces, drawn and joined to the walls they continue in one step: closed alone, the next question was
 * "Väggar ritade i bitar på samma linje" about the very pieces Rätta had just drawn (Gotlandsgatan 13 dec). Only rows
 * holding a new piece are joined; other pieces stay a question of their own. Call inside a transaction.
 */
function fillGaps(f: Finding, planId: string | null): void {
  if (!f.fix) return;
  execute('shapes.update', { label: f.fix.label, changes: f.fix.changes });
  const touched = new Set(f.shapeIds);
  for (let i = 0; i < MAX_FIX_STEPS; i++) {
    const next = inlinePairs(useFloorMapStore.getState().shapes, planId).find((pair) => pair.some((id) => touched.has(id)));
    if (!next) break;
    const kept = execute('wall.merge', { ids: next });
    if (!kept) break;
    touched.add(String(kept));
  }
}

export function fixFinding(f: Finding & { done?: { key: string; fallback: string; vars?: Record<string, string | number> } }): void {
  if (!f.fix) return;
  const planOfFix = useFloorMapStore.getState().currentPlanId;
  const floorBefore = floorSnapshot(useFloorMapStore.getState().shapes, planOfFix);
  if (f.fix.mergeInline) {
    const planId = useFloorMapStore.getState().currentPlanId;
    let count = 0;
    transaction(f.fix.label, () => {
      for (let i = 0; i < MAX_FIX_STEPS; i++) {
        const next = inlinePairs(useFloorMapStore.getState().shapes, planId)[0];
        if (!next || !execute('wall.merge', { ids: next })) break;
        count++;
      }
    });
    if (count) toast.success(withEffect(t('planReview.fixedInline', '{{count}} väggar färre, varje rad är en vägg nu', { count }), floorBefore, planOfFix), { action: undoStep(f.fix.label), duration: TOAST_MS });
    return;
  }
  if (f.fix.straighten) {
    const planId = useFloorMapStore.getState().currentPlanId;
    let done = new Set<string>();
    let stuckIds = new Set<string>();
    transaction(f.fix.label, () => ({ done, stuck: stuckIds } = straighten(f, planId)));
    const count = [...done].filter((id) => f.shapeIds.includes(id)).length;
    const stuck = f.shapeIds.filter((id) => stuckIds.has(id)).length;
    if (count) toast.success(withEffect(t('planReview.fixedSlant', '{{count}} väggar raka nu', { count }), floorBefore, planOfFix), { action: undoStep(f.fix.label), duration: TOAST_MS });
    // The row stays with the walls left, so Visa var still finds them (blind review 27 okt: they could not be found).
    const leftIds = f.shapeIds.filter((id) => stuckIds.has(id));
    if (stuck)
      toast.info(t('planReview.slantLeft', '{{count}} väggar står kvar snett: rummen runt dem skulle ändras. Dra dem raka med Shift, eller Låt vara.', { count: stuck }), {
        duration: TOAST_MS,
        action: { label: t('planReview.show', 'Visa var'), onClick: () => showFinding({ ...f, shapeIds: leftIds, fix: undefined }) },
      });
    return;
  }
  if (f.fix.remove) {
    execute('shape.delete', { ids: f.fix.remove, confirmed: true });
    const said = f.done ? t(f.done.key, f.done.fallback, f.done.vars) : t('planReview.fixedStub', 'Väggbiten är borta');
    toast.success(withEffect(said, floorBefore, planOfFix), { action: undoStep('Ta bort'), duration: TOAST_MS });
    return;
  }
  if (f.fix.merge) {
    const kept = execute('wall.merge', { ...f.fix.merge, label: f.fix.label });
    if (!kept) {
      toast.info(t('planReview.mergeFailed', 'Väggarna gick inte att slå ihop, så inget ändrades.'), { duration: TOAST_MS });
      return;
    }
    useFloorMapStore.getState().setSelectedShapeIds([kept]);
    toast.success(withEffect(t('planReview.fixedMerge', 'Väggarna är en vägg nu'), floorBefore, planOfFix), { action: undoStep(f.fix.label), duration: TOAST_MS });
    return;
  }
  const { add } = f.fix;
  if (add) {
    const shapes = add(useFloorMapStore.getState().shapes);
    transaction(f.fix.label, () => shapes.forEach((shape) => execute('shape.add', { shape })));
    if (!shapes.length) return;
  } else if (f.kind === 'gap') transaction(f.fix.label, () => fillGaps(f, planOfFix));
  else execute('shapes.update', { label: f.fix.label, changes: f.fix.changes });
  if (f.kind === 'overlap' && f.roomId) {
    const cut = f.fix.changes.some((c) => c.updates.coordinates);
    const now = useFloorMapStore.getState().shapes.find((s) => s.id === f.roomId);
    // Following walls needs walls that close round the room; planReview offers it only then, and says so if it still did not.
    if (!cut && !now?.metadata?.boundToWalls) {
      undo();
      toast.info(t('planReview.overlapFollowFailed', 'Väggarna runt rummet är inte slutna, så golvytan kan inte följa dem. Stäng väggarna och försök igen.'), { duration: TOAST_MS });
      return;
    }
    const m2 = (now?.area ?? 0).toLocaleString(i18n.resolvedLanguage ?? 'sv', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const name = now?.name?.trim() || t('planReview.theRoom', 'Rummet');
    toast.success(cut ? t('planReview.fixedOverlapCut', 'Delen som låg över rummet bredvid är bortklippt. {{name}} är nu {{m2}} m², och golvytan räknar inget dubbelt.', { name, m2 }) : t('planReview.fixedOverlap', 'Rummet följer väggarna igen'), {
      action: undoStep(f.fix.label),
      duration: TOAST_MS,
    });
    return;
  }
  const said = f.done ? t(f.done.key, f.done.fallback, f.done.vars) : fixedText(f);
  toast.success(withEffect(said, floorBefore, planOfFix), { action: undoStep(f.fix.label), duration: TOAST_MS });
}

/**
 * The import is over (its stages and questions answered): the drawing it laid under the plan is hidden, as
 * one Ångra step, instead of a review row asking for it (avskalningen kort 4). Lager brings it back. Left
 * shown when someone chose Låt vara for it on this plan.
 */
/** The undo step an import's own tidying is, so the list's Ångra knows it is still the latest. */
const TIDY_STEP = () => t('planReview.tidyStep', 'Småsaker rättade');

/**
 * The import is over: the small sure things it left (corners left open, walls in pieces, stubs, walls a hair
 * askew) are righted at once, as ONE Ångra step, and the plan remembers how many of each so the list can say
 * "12 småsaker rättade · Visa" (UX-rond 4 dec, sketch accepted 6 dec). Nothing that is a judgement is touched.
 */
export function tidyAfterImport(): void {
  const planId = useFloorMapStore.getState().currentPlanId;
  const kinds: Partial<Record<FindingKind, number>> = {};
  const tried = new Set<string>();
  transaction(TIDY_STEP(), () => {
    for (let i = 0; i < MAX_FIX_STEPS; i++) {
      const next = planReview(useFloorMapStore.getState().shapes, planId, dismissedOf(planId)).find(
        (f) => f.fix && SMALL_KINDS.includes(f.kind) && f.kind !== 'underlay' && !tried.has(f.id)
      );
      if (!next) break;
      tried.add(next.id);
      if (applyQuietly(next, planId)) kinds[next.kind] = (kinds[next.kind] ?? 0) + Math.max(1, next.kind === 'slant' ? next.shapeIds.length : 1);
    }
  });
  const count = Object.values(kinds).reduce((a, b) => a + (b ?? 0), 0);
  // Run again with nothing left (the dock closed after its last page): what was righted is still said.
  if (!planId || !count) return;
  setTidied(planId, { count, kinds });
  toast.success(i18n.t('planReview.tidied', { count, defaultValue_one: '1 småsak rättad', defaultValue_other: '{{count}} småsaker rättade' }) as string, {
    description: t('planReview.tidiedWhat', 'Hörn, väggar i bitar och sneda väggar. Se över ritningen visar vilka.'),
    action: { label: t('common.undo', 'Ångra'), onClick: undoTidy },
    duration: TOAST_MS,
  });
}

/** Ångra for the import's tidying, while it is still the latest step. */
export function canUndoTidy(): boolean {
  return latestStep()?.label === TIDY_STEP();
}

export function undoTidy(): void {
  if (!canUndoTidy()) return;
  undo();
  const planId = useFloorMapStore.getState().currentPlanId;
  if (planId) setTidied(planId, undefined);
}

function setTidied(planId: string, tidied: PlanTidied | undefined): void {
  const { plans, updatePlan } = useFloorMapStore.getState();
  const plan = plans.find((p) => p.id === planId);
  if (!plan) return;
  const viewSettings = { ...plan.viewSettings, reviewTidied: tidied };
  updatePlan(planId, { viewSettings });
  void updatePlanInDB(planId, { viewSettings }, { quiet: true, silentFailure: true });
}

export function hideUnderlayAfterImport(): void {
  const planId = useFloorMapStore.getState().currentPlanId;
  const f = planReview(useFloorMapStore.getState().shapes, planId, dismissedOf(planId)).find((x) => x.kind === 'underlay');
  if (!f?.fix) return;
  const fix = f.fix;
  // Straight after the import's own step it joins that step: one Ångra still takes the whole import back.
  const joined = joinStepThatAdded(f.shapeIds[0], () => execute('shapes.update', { label: fix.label, changes: fix.changes }));
  // Shown again from Lager, it is shown on purpose: the review does not ask to hide it once more (blind review 5 nov).
  if (planId) setDismissed(planId, [...new Set([...dismissedOf(planId), f.id])]);
  toast(t('planReview.underlayHidden', 'Ritningen under planen är dold, så rumsnamnen syns. Lager visar den igen.'), {
    ...(joined ? {} : { action: undoStep(fix.label) }),
    duration: TOAST_MS,
  });
}

/** One finding's fix, without a toast: false when it changed nothing (a merge refused, a stub already gone). */
function applyQuietly(f: Finding, planId: string | null): boolean {
  if (!f.fix) return false;
  if (f.fix.mergeInline) {
    let merged = 0;
    for (let i = 0; i < MAX_FIX_STEPS; i++) {
      const next = inlinePairs(useFloorMapStore.getState().shapes, planId)[0];
      if (!next || !execute('wall.merge', { ids: next })) break;
      merged++;
    }
    return merged > 0;
  }
  if (f.fix.remove) {
    const before = useFloorMapStore.getState().shapes.length;
    execute('shape.delete', { ids: f.fix.remove, confirmed: true });
    return useFloorMapStore.getState().shapes.length < before;
  }
  if (f.fix.straighten) return straighten(f, planId).done.size > 0;
  if (f.fix.merge) return false;
  if (f.kind === 'gap') fillGaps(f, planId);
  else execute('shapes.update', { label: f.fix.label, changes: f.fix.changes });
  return true;
}

/**
 * "Rätta alla": every finding of the tidy kinds (FIX_ALL_KINDS), as ONE Ångra step. Read again after each:
 * closing one corner can move the next, merging a row removes others' walls.
 */
export function fixAll(planId: string | null): number {
  let count = 0;
  const tried = new Set<string>();
  const label = t('planReview.fixAllStep', 'Rätta alla');
  const floorBefore = floorSnapshot(useFloorMapStore.getState().shapes, planId);
  transaction(label, () => {
    for (let i = 0; i < MAX_FIX_STEPS; i++) {
      const next = planReview(useFloorMapStore.getState().shapes, planId, dismissedOf(planId)).find(
        (f) => f.fix && FIX_ALL_KINDS.includes(f.kind) && !tried.has(f.id)
      );
      if (!next) break;
      tried.add(next.id);
      if (applyQuietly(next, planId)) count++;
    }
  });
  if (count) toast.success(withEffect(t('planReview.fixedAll', '{{count}} saker rättade', { count }), floorBefore, planId), { action: undoStep(label), duration: TOAST_MS });
  return count;
}

function setDismissed(planId: string, ids: string[]): void {
  const { plans, updatePlan } = useFloorMapStore.getState();
  const plan = plans.find((p) => p.id === planId);
  if (!plan) return;
  const viewSettings = { ...plan.viewSettings, reviewDismissed: ids };
  updatePlan(planId, { viewSettings });
  void updatePlanInDB(planId, { viewSettings }, { quiet: true, silentFailure: true });
}

/** Leave a finding as it is: it is not listed again on this plan, unless Ångra in the toast says otherwise. */
export function dismissFinding(planId: string | null, id: string): void {
  if (!planId) return;
  const before = dismissedOf(planId);
  setDismissed(planId, [...new Set([...before, id])]);
  toast(t('planReview.dismissed', 'Raden visas inte igen på den här ritningen'), {
    action: { label: t('common.undo', 'Ångra'), onClick: () => setDismissed(planId, dismissedOf(planId).filter((d) => d !== id)) },
    duration: TOAST_MS,
  });
}
