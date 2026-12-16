/**
 * An import that is not sure of itself lands stage by stage
 * (BACKLOG import-one-confirm-panel). Its rooms and the drawing under them are
 * already on the plan; the walls, then the furnishings, are shown one kind at
 * a time with "Ser det rätt ut?" — the same rhythm as tracing a layer, in the
 * import's review dock at the left edge with the plan framed beside it
 * (import-review-dock-one-diff-at-a-time).
 *
 * The rooms come first, as a question of their own: they lie over the drawing,
 * so wrong ones are seen at once, inside the walls the reader found (grey,
 * beslut L) so a room that runs out through a gap shows the gap. Wrong scale goes back to the dialog with the
 * scale choice open; "Ta bort allt" takes the rooms and the drawing back.
 *
 * Each stage is one transaction, so taking it back is the editor's own undo.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { planAreas } from '../utils/planAreas';
import { typedM2 } from './measuresGuessed';
import { useEditorUiStore } from './state/uiStore';
import { undo } from './core/executor';
import { analytics, AnalyticsEvents } from '@/lib/analytics';
import { StageStep, stageLaidIn } from './StageStep';
import { openImportQuestions } from './ImportQuestionsPanel';
import { pendingQuestions } from './importQuestions';
import { getUnifiedObjectById } from '../objectLibrary';
import { floorMaterialLabel } from '../utils/roomFinish';
import { useFloorMapStore } from '../store';
import { ImportDock } from './review/ImportDock';
import { boxOf, frameBesideDock } from './review/dockCamera';

const STAGE_LABELS = {
  rooms: { key: 'floormap.trace.stageRooms', fallback: 'rum' },
  walls: { key: 'floormap.importStages.walls', fallback: 'väggar där ritningen har streck, med dörrar och fönster' },
  details: { key: 'floormap.importStages.details', fallback: 'delar av inredning och el' },
} as const;

/** "badkar, 2 garderober, tvättställ": what the stage lays in, in the reader's language (blind review 19 okt). */
function objectList(ids: string[], t: (k: string, d: string) => string): string {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts]
    .map(([id, n]) => {
      const def = getUnifiedObjectById(id);
      const name = def ? t(def.nameKey, def.name) : id;
      return n > 1 ? `${n} × ${name}` : name;
    })
    .join(', ');
}

/**
 * A picture with no size on it: the rooms lie on the plan at a guessed scale, and the home's area is asked
 * here, beside them, with the guess said out loud (beslut 5 nov). The answer lays them in again at that size.
 */
function AreaAsk({ ask }: { ask: { oneFloor: boolean; before: Set<string>; apply: (m2: number) => void } }) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  // The import's own rooms: a drawing already on the plan is not this home (blind review 5 nov: 199 m² = 138 + 56).
  const now = useMemo(() => Math.round(planAreas(shapes.filter((s) => !ask.before.has(s.id)), planId).boaM2), [shapes, planId, ask.before]);
  const m2 = typedM2(value);
  const give = () => {
    if (m2) ask.apply(m2);
  };
  return (
    <div className="space-y-1.5 rounded-md border border-amber-200 bg-amber-50/60 p-2.5" data-testid="import-stage-area">
      <p className="text-sm text-gray-900">
        {t('floormap.importStages.areaAsk', 'Måtten är gissade, ritningen blev ≈ {{now}} m². Hur stor är bostaden?', { now })}
      </p>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          give();
        }}
      >
        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode="decimal"
          placeholder={t('floormap.pictureImport.areaPlaceholder', 't.ex. 112')}
          className="h-8 w-20 bg-white"
          data-testid="import-stage-area-input"
        />
        <span className="text-sm">m²</span>
        <Button type="submit" size="sm" variant="outline" disabled={!m2} data-testid="import-stage-area-apply">
          {t('floormap.importStages.areaApply', 'Rätta måtten')}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        {ask.oneFloor && `${t('floormap.pictureImport.oneFloor', 'Bilden ser ut att visa en våning.')} `}
        {t('floormap.importStages.areaHint', 'Boarean står i annonsen. Rummen läggs in igen i rätt storlek.')}
      </p>
    </div>
  );
}

export function ImportStagesPanel() {
  const { t } = useTranslation();
  const run = useEditorUiStore((s) => s.importStages);
  const hasPreview = useEditorUiStore((s) => !!s.importPreview);
  const [index, setIndex] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const [roomsOk, setRoomsOk] = useState(false);

  useEffect(() => {
    setIndex(0);
    setSkipped(false);
    setRoomsOk(false);
  }, [run]);

  // The reader's walls are shown while the rooms are asked about; the walls stage lays the real ones in.
  useEffect(() => {
    if (!run || roomsOk) useEditorUiStore.getState().setImportPreview(null);
  }, [run, roomsOk]);

  // Every stage answered: if the import has questions, they follow at once instead of a "Klart" to close first.
  const finished = !!run && roomsOk && index >= run.stages.length;
  useEffect(() => {
    if (!finished || !pendingQuestions()) return;
    useEditorUiStore.getState().setImportStages(null);
    openImportQuestions();
  }, [finished]);

  // The rooms just laid in, framed beside the dock: they are what the first question is about.
  useEffect(() => {
    if (!run) return;
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const onPlan = shapes.filter((s) => (!currentPlanId || s.planId === currentPlanId) && !s.hidden);
    frameBesideDock(boxOf(onPlan.filter((s) => s.type === 'room').map((s) => s.id)), 0.8);
  }, [run]);

  if (!run) return null;
  const close = () => {
    useEditorUiStore.getState().setImportStages(null);
    openImportQuestions();
  };
  const stage = run.stages[index];
  const verdict = (choice: string) => analytics.capture(AnalyticsEvents.DRAWING_IMPORT_CHOSEN, { choice: `stage_${stage?.id}_${choice}` });
  const next = () => setIndex((i) => i + 1);
  // One click lays the stage in and goes on; the toast's Ångra takes it back.
  const layIn = (s: NonNullable<typeof stage>) => {
    s.apply();
    verdict('keep');
    stageLaidIn(t, s.count, t(STAGE_LABELS[s.id].key, STAGE_LABELS[s.id].fallback), () => {
      analytics.capture(AnalyticsEvents.DRAWING_IMPORT_CHOSEN, { choice: `stage_${s.id}_discard` });
      setSkipped(true);
    });
    next();
  };
  const roomsRight = () => {
    analytics.capture(AnalyticsEvents.DRAWING_IMPORT_CHOSEN, { choice: 'stage_rooms_keep' });
    setRoomsOk(true);
    // "Ja, lägg in väggarna": the next stage goes in straight away.
    if (stage) layIn(stage);
  };
  const takeBack = (choice: 'wrong_scale' | 'remove_all') => {
    analytics.capture(AnalyticsEvents.DRAWING_IMPORT_CHOSEN, { choice: `stage_rooms_${choice}` });
    undo();
    useEditorUiStore.getState().setImportStages(null);
    if (choice === 'wrong_scale') run.rescale?.();
  };

  return (
    <ImportDock
      testId="import-stages-panel"
      sheet={{ name: run.name }}
      title={t('floormap.importStages.title', '{{rooms}} rum från {{name}} ligger på planen', { rooms: run.rooms, name: run.name })}
      onClose={close}
    >
        {!roomsOk ? (
          <div className="space-y-2" data-testid="import-stage-rooms">
            {run.askArea && <AreaAsk ask={run.askArea} />}
            <p className="text-sm">
              {hasPreview
                ? t('floormap.importStages.roomsAskWalls', 'Rummen ligger innanför väggarna jag hittade (grått). Stämmer rummen?')
                : t('floormap.importStages.roomsAsk', 'De ligger över ritningen. Stämmer rummen?')}
            </p>
            {!!run.roomFloors?.length && (
              <p className="text-xs text-gray-600" data-testid="import-stage-room-floors">
                {t('floormap.importStages.roomsFloors', '{{count}} rum får golv ur ritningen: {{list}}.', {
                  count: run.roomFloors.length,
                  list: [...new Set(run.roomFloors.map((f) => f.material))]
                    .map((material) => {
                      const label = floorMaterialLabel(material);
                      const rooms = run.roomFloors!.filter((f) => f.material === material).map((f) => f.room);
                      return t('floormap.importStages.floorIn', '{{material}} i {{room}}', {
                        material: label ? t(label.key, label.fallback).toLowerCase() : material,
                        room: rooms.length > 1 ? `${rooms.slice(0, -1).join(', ')} ${t('common.and', 'och')} ${rooms[rooms.length - 1]}` : rooms[0],
                      });
                    })
                    .join('; '),
                })}
              </p>
            )}
            <p className="text-xs text-muted-foreground" data-testid="import-stage-rooms-wrong">
              {t('floormap.importStages.roomsWrong', 'Fel rum? Dela det med Dela rum, eller säg ja och rita väggen som saknas, så följer rummen med.')}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={roomsRight} data-testid="import-stage-rooms-keep">
                {stage
                  ? stage.id === 'walls'
                    ? t('floormap.importStages.roomsKeepWalls', 'Ja, lägg in väggarna')
                    : t('floormap.importStages.roomsKeepRest', 'Ja, lägg in resten')
                  : t('floormap.importStages.roomsDone', 'Ja')}
              </Button>
              {run.rescale && (
                <Button size="sm" variant="outline" onClick={() => takeBack('wrong_scale')} data-testid="import-stage-rooms-rescale">
                  {t('floormap.importStages.roomsRescale', 'Nej: fel skala')}
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => takeBack('remove_all')} data-testid="import-stage-rooms-remove">
                {t('floormap.importStages.roomsRemove', 'Ta bort allt')}
              </Button>
            </div>
          </div>
        ) : stage ? (
          <div className="space-y-2" data-testid={`import-stage-${stage.id}`}>
            <StageStep
              what={t(STAGE_LABELS[stage.id].key, STAGE_LABELS[stage.id].fallback)}
              count={stage.count}
              step={index + 1}
              total={run.stages.length}
              onApply={() => layIn(stage)}
              onSkip={() => {
                verdict('skip');
                setSkipped(true);
                next();
              }}
              testPrefix="import-stage"
            />
            {stage.objectIds && stage.objectIds.length > 0 && (
              <p className="text-xs text-muted-foreground" data-testid="import-stage-objects">
                {objectList(stage.objectIds, t)}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2" data-testid="import-stages-done">
            <p className="text-sm text-muted-foreground">
              {skipped
                ? t('floormap.importStages.done', 'Klart. Det du hoppade över kan du rita själv ovanpå ritningen.')
                : t('floormap.importStages.doneAll', 'Klart. Det jag kände igen ligger på planen. Jämför med ritningen: saknas något ritar du det själv.')}
            </p>
            <Button size="sm" onClick={close}>
              {t('common.close', 'Stäng')}
            </Button>
          </div>
        )}
    </ImportDock>
  );
}
