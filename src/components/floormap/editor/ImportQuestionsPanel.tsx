/**
 * After an import: its questions one at a time, in the import's review dock at
 * the left edge (import-review-dock-one-diff-at-a-time), the thing asked about
 * framed on the plan beside it; ‹ › and ← → page between them. The first chip is
 * the reader's own guess and Enter takes it. Never a modal: the plan stays usable.
 *
 * A room's chips are its SORT; a name field beside them takes the drawing's
 * own word ("Korridor"). "‹ Föregående" goes back without undoing anything:
 * the answer shows, and a new choice replaces it as one more Ångra step.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useEditorUiStore } from './state/uiStore';
import { Button } from '@/components/ui/button';
import { releaseRoomShape } from './roomShapeRelease';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from './core/commands';
import { DockPager, ImportDock } from './review/ImportDock';
import { boxOf, frameBesideDock } from './review/dockCamera';
import { shapeBounds } from './geometry/bounds';
import { pointInPolygon } from './geometry/pointInPolygon';
import { useImportDock } from './review/dockState';
import { dismissedOf, hideUnderlayAfterImport, tidyAfterImport } from './review/reviewActions';
import { planReview } from './review/planReview';

/** The import is over: the drawing under it steps back, and the small sure things it left are righted. */
function importOver() {
  hideUnderlayAfterImport();
  tidyAfterImport();
}
import { PlanReviewList, usePlanReview } from './review/PlanReviewRow';
import { answer, isRoomRow, notARoom, pendingQuestions, skip, sortOfName, type ImportQuestion } from './importQuestions';
import { answerCheck, CHECK, renameChecked } from './importSelfCheck';

/** After this many of the reader's own guesses in a row, the rest are offered as they are. */
const AGREED_IN_A_ROW = 3;

/** What was answered at a step, so going back shows it. */
interface Given {
  choiceId?: string;
  name?: string;
  skipped?: boolean;
}

/** Open the newest import's questions, if it left any. */
export function openImportQuestions(): void {
  const pending = pendingQuestions();
  useEditorUiStore.getState().setImportQuestions(pending);
  // Nothing left to ask: the import is over, and the drawing under it steps back.
  if (!pending) importOver();
}

/** Beside the dock, the asked-about thing and the room round it fill this much of the view. */
const FILL = { room: 0.7 };

const roomsOnPlan = () => {
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  return shapes.filter((s) => s.type === 'room' && !s.hidden && (!currentPlanId || !s.planId || s.planId === currentPlanId));
};

/** The whole plan beside the dock: where you are left when the questions end (UX-rond 4 dec: left at 300 %). */
function frameWholePlan() {
  frameBesideDock(boxOf(roomsOnPlan().map((r) => r.id)), 0.8);
}

/** Zoom and pan so the asked-about shape stands beside the dock, with the room it stands in. */
function bringIntoView(shapeId: string, also: string[] = [], kind?: ImportQuestion['kind']) {
  const shape = useFloorMapStore.getState().shapes.find((s) => s.id === shapeId);
  if (!shape) return;
  // Naming a room needs the whole plan: "Rum 1" is told from the others by where it lies (blind review 4 nov).
  if (kind === 'room_name') return frameWholePlan();
  // A thing is asked about in its room, never alone at 300 % (UX-rond 4 dec: "Vad står här?" showed only a box).
  const box = shapeBounds(shape);
  const centre = box && { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  const room = shape.type === 'room' || !centre ? undefined : roomsOnPlan().find((r) => pointInPolygon(centre, (r.coordinates as { points?: { x: number; y: number }[] }).points ?? []));
  frameBesideDock(boxOf([shapeId, ...also, ...(room ? [room.id] : [])]), FILL.room);
}

export function ImportQuestionsPanel() {
  const { t } = useTranslation();
  const run = useEditorUiStore((s) => s.importQuestions);
  const staging = useEditorUiStore((s) => s.importStages !== null);
  // One dock at a time: a sheet being read, or a sheet's wall views, come first.
  const dockBusy = useImportDock((s) => s.sheetOpen || s.run !== null);
  const [index, setIndex] = useState(0);
  const [streak, setStreak] = useState(0);
  const [given, setGiven] = useState<Record<number, Given>>({});
  const [ownName, setOwnName] = useState('');
  /** "Formen är fel": the room has corner grips; the panel waits for "Klar med formen". */
  const [shaping, setShaping] = useState(false);
  /** The room as it was before "Formen är fel" freed it: put back when no corner was moved. */
  const beforeShaping = useRef<FloorMapShape | null>(null);
  /** Every question answered and the plan has things to tidy: the same dock shows "Se över ritningen" last. */
  const [reviewing, setReviewing] = useState(false);
  // The drawing under the plan is hidden when the import ends, so it is not one of the things to tidy here.
  const findings = usePlanReview().filter((f) => f.kind !== 'underlay');

  useEffect(() => {
    setIndex(0);
    setStreak(0);
    setGiven({});
    setReviewing(false);
  }, [run]);

  const questions: ImportQuestion[] = useMemo(() => run?.questions ?? [], [run]);
  const q = questions[index];
  const earlier = given[index];

  useEffect(() => {
    setShaping(false);
    setOwnName(earlier?.name ?? '');
    // Only when the question changes: typing must not be overwritten by the stored answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, run]);

  useEffect(() => {
    const ui = useEditorUiStore.getState();
    ui.setQuestionTarget(q?.shapeId ?? null, q?.also);
    if (q) bringIntoView(q.shapeId, q.also, q.kind);
  }, [q]);

  const close = () => {
    useEditorUiStore.getState().setImportQuestions(null);
    importOver();
    frameWholePlan();
  };
  const next = () => {
    if (index + 1 < questions.length) return setIndex(index + 1);
    // The last one answered: say it ended, rather than the panel just vanishing (blind reviews 19 okt).
    toast.success(t('floormap.importQuestions.done', 'Klart. Det jag kände igen ligger på planen. Saknas något ritar du det själv.'));
    importOver();
    // Read again: the tidying just righted the small things, so only what is a question is left to show.
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    if (planReview(shapes, currentPlanId, dismissedOf(currentPlanId)).some((f) => f.kind !== 'underlay')) {
      useEditorUiStore.getState().setQuestionTarget(null);
      frameWholePlan();
      return setReviewing(true);
    }
    close();
  };
  const pick = (choiceId: string) => {
    if (!q) return;
    if ((q.kind === 'room_size' || q.kind === 'room_leak') && choiceId === CHECK.reshape) return reshape();
    const guessed = choiceId === q.choices[0]?.id && !ownName.trim();
    const name = q.kind === 'room_name' ? ownName.trim() || undefined : undefined;
    answer(q, choiceId, guessed, name);
    setGiven((g) => ({ ...g, [index]: { choiceId, name } }));
    setStreak(guessed ? streak + 1 : 0);
    next();
  };
  const pickName = () => {
    if (!q) return;
    // An oversized room drawn right is often misnamed: the typed name settles it.
    if (q.kind === 'room_size') {
      if (!ownName.trim()) return;
      renameChecked(q, ownName.trim());
      setGiven((g) => ({ ...g, [index]: { name: ownName.trim() } }));
      setStreak(0);
      return next();
    }
    if (!ownName.trim()) return pick(q.choices[0].id);
    pick(sortOfName(q, ownName));
  };
  const pass = () => {
    if (!q) return;
    skip(q);
    setGiven((g) => ({ ...g, [index]: { skipped: true } }));
    setStreak(0);
    next();
  };
  const noRoom = () => {
    if (!q) return;
    // The room goes, and the effect below moves on as for any room deleted on the plan.
    notARoom(q);
    setGiven((g) => ({ ...g, [index]: { skipped: true } }));
    setStreak(0);
  };
  // The thing asked about was deleted on the plan: its question goes too (blind review 3, 20 okt).
  const gone = useFloorMapStore((s) => !!q && !s.shapes.some((x) => x.id === q.shapeId));
  useEffect(() => {
    if (!gone) return;
    if (index + 1 < questions.length) setIndex(index + 1);
    else close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gone]);
  const back = () => {
    if (index > 0) setIndex(index - 1);
  };
  const reshape = () => {
    const store = useFloorMapStore.getState();
    const room = store.shapes.find((s) => s.id === q?.shapeId);
    if (!room) return;
    beforeShaping.current = room.metadata?.manualShape ? null : room;
    if (!room.metadata?.manualShape) releaseRoomShape(room, t('floormap.importQuestions.shapeStep', 'Rätta rummets form'));
    store.setSelectedShapeIds([room.id]);
    setShaping(true);
  };
  // Back to the same question: the shape was part of it, the name still is (blind review 19 okt).
  // "Klar" without a corner moved changes nothing: the room follows its walls as before (blind review 19 okt).
  const shapeDone = () => {
    const was = beforeShaping.current;
    beforeShaping.current = null;
    const now = was && useFloorMapStore.getState().shapes.find((s) => s.id === was.id);
    const moved = !(was && now && JSON.stringify(now.coordinates) === JSON.stringify(was.coordinates));
    if (!moved) execute('shape.update', { id: was!.id, updates: { metadata: was!.metadata } });
    useFloorMapStore.getState().clearSelection();
    setShaping(false);
    // An oversized room looked at with its corners in hand is settled, moved or not (blind review 20 okt: the row came back).
    if (q?.kind === 'room_size' || q?.kind === 'room_leak') {
      answerCheck(q, CHECK.fine);
      setGiven((g) => ({ ...g, [index]: { choiceId: CHECK.reshape } }));
      next();
    }
  };
  // "Låt golvytan följa väggarna" from the room's bar ends the shaping too.
  const stillManual = useFloorMapStore((s) => !!s.shapes.find((x) => x.id === q?.shapeId)?.metadata?.manualShape);
  useEffect(() => {
    if (shaping && !stillManual) setShaping(false);
  }, [shaping, stillManual]);
  // Back at an answered question: forward keeps the answer; "Hoppa över" would throw it away.
  const forward = () => next();

  useEffect(() => {
    if (!q || reviewing) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        e.stopPropagation();
        if (shaping) shapeDone();
        else pick(q.choices[0].id);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  if (!run || !q || staging || dockBusy) return null;
  if (reviewing) {
    return (
      <ImportDock
        testId="import-review-panel"
        sheet={run.name ? { name: run.name } : null}
        title={t('planReview.title', 'Se över ritningen')}
        onClose={close}
        footer={
          <Button size="sm" onClick={close} data-testid="import-review-done">
            {t('floormap.importQuestions.reviewDone', 'Klar')}
          </Button>
        }
      >
        <div className="-mx-3 text-xs" data-testid="import-review-list">
          <PlanReviewList findings={findings} />
        </div>
      </ImportDock>
    );
  }
  const rest = questions.length - index;
  const goNext = () => {
    if (index + 1 < questions.length) setIndex(index + 1);
  };

  return (
    <ImportDock
      testId="import-questions-panel"
      sheet={run.name ? { name: run.name } : null}
      title={q.text}
      onClose={close}
      closeLabel={t('floormap.importQuestions.closeHint', 'Sluta fråga. Det som inte är besvarat står kvar som det är.')}
      onSwipe={(dir) => (dir > 0 ? goNext() : back())}
      footer={
        shaping ? (
          <Button size="sm" onClick={shapeDone} data-testid="import-question-shape-done">
            {t('floormap.importQuestions.shapeDone', 'Klar med formen')}
          </Button>
        ) : earlier ? (
          <Button size="sm" variant="ghost" onClick={forward} data-testid="import-question-forward" title={t('floormap.importQuestions.forwardHint', 'Gå vidare. Svaret står kvar som det är.')}>
            {t('floormap.importQuestions.forward', 'Nästa ›')}
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={pass} data-testid="import-question-skip">
            {t('floormap.importQuestions.skip', 'Hoppa över')}
          </Button>
        )
      }
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        {/* The pager's ‹ is the way back: a "‹ Föregående" beside it said the same twice (avskalningen kort 4). */}
        <DockPager n={index + 1} total={questions.length} onPrev={back} onNext={goNext} testId="import-questions" />
        {questions.length <= 1 && (
          <span className="text-xs text-gray-500" data-testid="import-questions-count">
            {t('floormap.importQuestions.count', '{{n}} av {{total}}', { n: index + 1, total: questions.length })}
          </span>
        )}
      </div>
      {q.kind === 'room_name' && !shaping && (
        <p className="mb-3 text-xs text-gray-500">{t('floormap.importQuestions.roomEffect', 'Namnet och sorten hamnar på rummet.')}</p>
      )}
      {shaping && (
        <p className="text-xs text-gray-600" data-testid="import-question-shaping">
          {t('floormap.importQuestions.shaping', 'Dra i hörnen. De fäster mot väggarnas insida.')}
        </p>
      )}
      {earlier?.skipped && (
        <p className="mb-2 text-xs text-gray-400" data-testid="import-question-skipped">
          {t('floormap.importQuestions.skipped', 'Du hoppade över den här.')}
        </p>
      )}
      {!shaping && (
        <div className="flex flex-wrap items-center gap-1.5">
          {q.choices.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => pick(c.id)}
              aria-pressed={earlier?.choiceId === c.id}
              title={
                earlier?.choiceId === c.id
                  ? t('floormap.importQuestions.chosenHint', 'Den sort rummet fick. Välj en annan för att byta.')
                  : i === 0
                  ? t('floormap.importQuestions.guessHint', 'Min gissning. Enter väljer den.')
                  : undefined
              }
              className={`h-8 rounded-full border px-3 text-xs ${
                earlier?.choiceId === c.id
                  ? 'border-gray-900 bg-gray-900 text-white'
                  : i === 0
                  ? 'border-gray-900 text-gray-900'
                  : 'border-gray-200 text-gray-700 hover:border-gray-400'
              }`}
              data-testid={`import-question-choice-${c.id}`}
            >
              {c.label}
              {i === 0 && <span className="ml-1.5 text-[10px] text-gray-400">⏎</span>}
            </button>
          ))}
          {(q.kind === 'room_name' || q.kind === 'room_size') && (
            <input
              value={ownName}
              onChange={(e) => setOwnName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  pickName();
                }
                if (e.key === 'Escape') (e.target as HTMLInputElement).blur();
              }}
              placeholder={
                q.kind === 'room_size'
                  ? t('floormap.importChecks.rightName', 'Rätt namn, t.ex. Sovrum')
                  : t('floormap.importQuestions.ownName', 'Eget namn, t.ex. Korridor')
              }
              className="mt-1 h-8 w-full rounded-full border border-gray-200 px-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
              data-testid="import-question-name"
              aria-label={t('floormap.importQuestions.ownNameHint', 'Skriv det namn rummet ska ha. Enter sparar det.')}
            />
          )}
        </div>
      )}
      {!shaping && (q.kind === 'room_name' || isRoomRow(q)) && (
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t pt-3">
          {q.kind === 'room_name' && (
            <button
              type="button"
              onClick={reshape}
              className="text-xs text-gray-500 underline hover:text-gray-900"
              data-testid="import-question-reshape"
              title={t('floormap.importQuestions.reshapeHint', 'Rummet får hörn du kan dra, om ritningen tog med för mycket eller för lite.')}
            >
              {t('floormap.importQuestions.reshape', 'Formen är fel')}
            </button>
          )}
          {isRoomRow(q) && (
            <button
              type="button"
              onClick={noRoom}
              className="text-xs text-gray-500 underline hover:text-gray-900"
              data-testid="import-question-not-a-room"
              title={t('floormap.importQuestions.notARoomHint', 'Ytan tas bort från planen, t.ex. en uteplats eller ett trapphål. Ångra tar tillbaka den.')}
            >
              {t('floormap.importQuestions.notARoom', 'Det här är inget rum')}
            </button>
          )}
        </div>
      )}
      {streak >= AGREED_IN_A_ROW && rest > 1 && (
        <button type="button" onClick={close} className="mt-3 text-xs text-blue-700 hover:underline" data-testid="import-questions-rest-ok">
          {t('floormap.importQuestions.restOk', 'Resten ser rätt ut ({{count}} kvar som de är)', { count: rest })}
        </button>
      )}
    </ImportDock>
  );
}
