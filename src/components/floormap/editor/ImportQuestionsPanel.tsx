/**
 * After an import: its questions one at a time, at the bottom edge so the
 * plan stays in view (BACKLOG import-questions-on-canvas). The thing asked
 * about is framed on the plan; the first chip is the reader's own guess and
 * Enter takes it. Never a modal: the plan stays usable underneath.
 *
 * A room's chips are its SORT; a name field beside them takes the drawing's
 * own word ("Korridor"). "‹ Föregående" goes back without undoing anything:
 * the answer shows, and a new choice replaces it as one more Ångra step.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { useEditorUiStore } from './state/uiStore';
import { Button } from '@/components/ui/button';
import { releaseRoomShape } from './roomShapeRelease';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from './core/commands';
import { shapeBounds } from './geometry/bounds';
import { answer, isRoomRow, notARoom, pendingQuestions, skip, sortOfName, type ImportQuestion } from './importQuestions';
import { answerCheck, CHECK, renameChecked } from './importSelfCheck';

/** After this many of the reader's own guesses in a row, the rest are offered as they are. */
const AGREED_IN_A_ROW = 3;
const MIN_ZOOM = 0.1;
/** Closer than this the room fills the screen and nothing round it says which room it is (blind review 19 okt: 404 %). */
const MAX_ZOOM = 3;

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
}

/** Above the panel, the asked-about thing fills this much of the view; a cupboard still shows its room. */
const FILL = { room: 0.7, object: 0.25 };
const PANEL_PX = 170;

/** Zoom and pan so the asked-about shape fills the plan above the panel. */
function bringIntoView(shapeId: string, also: string[] = []) {
  const store = useFloorMapStore.getState();
  const shape = store.shapes.find((s) => s.id === shapeId);
  const boxes = [shapeId, ...also].map((id) => store.shapes.find((s) => s.id === id)).filter(Boolean).map((s) => shapeBounds(s!)).filter(Boolean);
  const b = boxes.length
    ? {
        minX: Math.min(...boxes.map((x) => x!.minX)),
        minY: Math.min(...boxes.map((x) => x!.minY)),
        maxX: Math.max(...boxes.map((x) => x!.maxX)),
        maxY: Math.max(...boxes.map((x) => x!.maxY)),
      }
    : null;
  const canvas = document.querySelector<HTMLElement>('[data-testid="editor-v2-canvas"]');
  if (!shape || !b || !canvas) return;
  const w = canvas.clientWidth, h = canvas.clientHeight - PANEL_PX;
  const fill = shape.type === 'room' || also.length ? FILL.room : FILL.object;
  const bw = Math.max(b.maxX - b.minX, 1), bh = Math.max(b.maxY - b.minY, 1);
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.min((w * fill) / bw, (h * fill) / bh)));
  store.setViewState({
    zoom,
    panX: w / 2 - ((b.minX + b.maxX) / 2) * zoom,
    panY: h / 2 - ((b.minY + b.maxY) / 2) * zoom,
  });
}

export function ImportQuestionsPanel() {
  const { t } = useTranslation();
  const run = useEditorUiStore((s) => s.importQuestions);
  const staging = useEditorUiStore((s) => s.importStages !== null);
  const [index, setIndex] = useState(0);
  const [streak, setStreak] = useState(0);
  const [given, setGiven] = useState<Record<number, Given>>({});
  const [ownName, setOwnName] = useState('');
  /** "Formen är fel": the room has corner grips; the panel waits for "Klar med formen". */
  const [shaping, setShaping] = useState(false);
  /** The room as it was before "Formen är fel" freed it: put back when no corner was moved. */
  const beforeShaping = useRef<FloorMapShape | null>(null);

  useEffect(() => {
    setIndex(0);
    setStreak(0);
    setGiven({});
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
    if (q) bringIntoView(q.shapeId, q.also);
  }, [q]);

  const close = () => useEditorUiStore.getState().setImportQuestions(null);
  const next = () => {
    if (index + 1 < questions.length) return setIndex(index + 1);
    close();
    // The last one answered: say it ended, rather than the panel just vanishing (blind reviews 19 okt).
    toast.success(t('floormap.importQuestions.done', 'Klart. Svaren ligger på rummen och sakerna på planen.'));
  };
  const pick = (choiceId: string) => {
    if (!q) return;
    if (q.kind === 'room_size' && choiceId === CHECK.reshape) return reshape();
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
    if (q?.kind === 'room_size') {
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
    if (!q) return;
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

  if (!run || !q || staging) return null;
  const rest = questions.length - index;

  return (
    <div
      className="absolute bottom-6 left-1/2 z-30 w-[min(32rem,calc(100%-2rem))] -translate-x-1/2"
      data-testid="import-questions-panel"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="rounded-xl border bg-white p-3 shadow-lg">
        <div className="mb-2 flex items-start justify-between gap-2">
          <p className="text-sm text-gray-900">
            {index > 0 && (
              <button
                type="button"
                onClick={back}
                className="mr-2 text-xs text-gray-500 hover:text-gray-900 hover:underline"
                data-testid="import-questions-back"
                title={t('floormap.importQuestions.backHint', 'Visa förra frågan och ditt svar. Inget ångras; ett nytt val ersätter svaret.')}
              >
                {t('floormap.importQuestions.back', '‹ Föregående')}
              </button>
            )}
            <span className="mr-2 text-xs text-gray-500" data-testid="import-questions-count">
              {t('floormap.importQuestions.count', '{{n}} av {{total}}', { n: index + 1, total: questions.length })}
            </span>
            {q.text}
          </p>
          <button
            type="button"
            onClick={close}
            className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            title={t('floormap.importQuestions.closeHint', 'Sluta fråga. Det som inte är besvarat står kvar som det är.')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {q.kind === 'room_name' && !shaping && (
          <p className="-mt-1 mb-2 text-xs text-gray-500">
            {t('floormap.importQuestions.roomEffect', 'Namnet och sorten hamnar på rummet.')}
          </p>
        )}
        {shaping && (
          <div className="flex items-center justify-between gap-3" data-testid="import-question-shaping">
            <p className="text-xs text-gray-600">
              {t('floormap.importQuestions.shaping', 'Dra i hörnen. De fäster mot väggarnas insida.')}
            </p>
            <Button size="sm" onClick={shapeDone} data-testid="import-question-shape-done">
              {t('floormap.importQuestions.shapeDone', 'Klar med formen')}
            </Button>
          </div>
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
              className="h-8 w-48 rounded-full border border-gray-200 px-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
              data-testid="import-question-name"
              aria-label={t('floormap.importQuestions.ownNameHint', 'Skriv det namn rummet ska ha. Enter sparar det.')}
            />
          )}
          {earlier ? (
            <button
              type="button"
              onClick={forward}
              className="h-8 px-2 text-xs text-gray-500 hover:text-gray-900"
              data-testid="import-question-forward"
              title={t('floormap.importQuestions.forwardHint', 'Gå vidare. Svaret står kvar som det är.')}
            >
              {t('floormap.importQuestions.forward', 'Nästa ›')}
            </button>
          ) : (
            <button
              type="button"
              onClick={pass}
              className="h-8 px-2 text-xs text-gray-500 hover:text-gray-900"
              data-testid="import-question-skip"
            >
              {t('floormap.importQuestions.skip', 'Hoppa över')}
            </button>
          )}
        </div>
        )}
        {q.kind === 'room_name' && !shaping && (
          <button
            type="button"
            onClick={reshape}
            className="mt-2 text-xs text-gray-500 underline hover:text-gray-900"
            data-testid="import-question-reshape"
            title={t('floormap.importQuestions.reshapeHint', 'Rummet får hörn du kan dra, om ritningen tog med för mycket eller för lite.')}
          >
            {t('floormap.importQuestions.reshape', 'Formen är fel')}
          </button>
        )}
        {isRoomRow(q) && !shaping && (
          <button
            type="button"
            onClick={noRoom}
            className={`${q.kind === 'room_name' ? 'ml-4 ' : ''}mt-2 text-xs text-gray-500 underline hover:text-gray-900`}
            data-testid="import-question-not-a-room"
            title={t('floormap.importQuestions.notARoomHint', 'Ytan tas bort från planen, t.ex. en uteplats eller ett trapphål. Ångra tar tillbaka den.')}
          >
            {t('floormap.importQuestions.notARoom', 'Det här är inget rum')}
          </button>
        )}
        {streak >= AGREED_IN_A_ROW && rest > 1 && (
          <button
            type="button"
            onClick={close}
            className="mt-2 text-xs text-blue-700 hover:underline"
            data-testid="import-questions-rest-ok"
          >
            {t('floormap.importQuestions.restOk', 'Resten ser rätt ut ({{count}} kvar som de är)', { count: rest })}
          </button>
        )}
      </div>
    </div>
  );
}
