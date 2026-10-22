/**
 * Wall views read from the plan's "Ladda upp en ritning", one view at a time in the import's review
 * dock (import-review-dock-one-diff-at-a-time): each view is matched to the room wall as long as it is
 * wide, said in words ("Passar väggen åt norr i Kök"), and that wall lights up on the plan beside the
 * dock. "Öppna väggen" opens it with the sheet already read, the dock stays, and laying it on moves
 * to the next view. Two walls as wide as the view, or the wrong one suggested: "Fel vägg? Välj en
 * annan" lists the others. No wall within 15 %: the walls are offered and none is suggested.
 */

import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import i18n from '@/i18n/config';
import { Button } from '@/components/ui/button';
import type { ElevationView } from '@/lib/vectorPlan/elevations';
import { useFloorMapStore } from '../store';
import { mmToWorld } from './core/units';
import { useEditorUiStore } from './state/uiStore';
import { useDrawingHandoff } from './state/drawingHandoff';
import { sheetRoomType, wallsForViews, type WallFit } from '../elevation/sheetWalls';
import { DockPager, ImportDock, type DockSheet } from './review/ImportDock';
import { runDone, useImportDock, type WallViewRun } from './review/dockState';
import { boxOf, frameBesideDock } from './review/dockCamera';

const mmText = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

/** A sheet of wall views becomes a run in the dock, its views in reading order. */
export function startWallViewRun(views: ElevationView[], bytes: Uint8Array, name: string, sheet: DockSheet): void {
  const ordered = [...views].sort((a, b) => a.floorY - b.floorY || a.x0 - b.x0);
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  const walls = wallsForViews(
    ordered.map((v) => ({ widthMm: v.widthMm, door: v.doors.length > 0 })),
    shapes,
    currentPlanId,
    mmToWorld(1),
    sheetRoomType(name),
  );
  useImportDock.getState().startRun({
    bytes,
    name,
    sheet,
    views: ordered.map((v, i) => ({ widthMm: v.widthMm, x0: v.x0, floorY: v.floorY, walls: walls[i] })),
  });
}

/** The wall a view goes to: the one picked by hand, else the suggestion (null when nothing is suggested). */
export function wallOfView(run: WallViewRun, i: number): WallFit | null {
  const { candidates, suggest } = run.views[i].walls;
  const picked = run.chosenWall[i];
  if (picked) return candidates.find((c) => c.wallId === picked) ?? null;
  return suggest ? candidates[0] ?? null : null;
}

/** Open the view's wall in the wall view, with the sheet already read at that view. */
export function openViewWall(run: WallViewRun, i: number, fit: WallFit, opts: { peek?: boolean } = {}): void {
  const view = run.views[i];
  const ui = useEditorUiStore.getState();
  // peek: only walk the wall view to the wall, so the question and the wall it is about show together.
  ui.setPendingWallImport({ bytes: run.bytes, name: run.name, wallId: fit.wallId, view: { x0: view.x0, floorY: view.floorY }, at: fit.at, peek: opts.peek });
  // `facing.at`: the page the view was matched to, when its wall backs more than one page of the room.
  ui.setElevationRequest({ roomShapeId: fit.roomShapeId, wallId: fit.wallId, facing: { direction: fit.direction, at: fit.at } });
}

/** "Fortsätt importen": the run ends, the wall view closes, and the folder's next sheet comes. */
export function continueImport(): void {
  const run = useImportDock.getState().run;
  // Views left without an answer are said, not dropped in silence (blind review 22 okt).
  const left = run ? run.views.filter((_, i) => !run.outcome[i]).length : 0;
  if (run && left > 0) {
    toast.info(i18n.t('importDock.viewsLeft', '{{count}} vyer i {{name}} lades inte in. Läs in bladet igen när du vill.', { count: left, name: run.name.replace(/\.pdf$/i, '') }) as string);
  }
  useImportDock.getState().endRun();
  useEditorUiStore.getState().setQuestionTarget(null);
  const store = useFloorMapStore.getState();
  if (store.viewMode === 'elevation') store.setViewMode('floor');
}

/** The run's current view, as the dock's question; on the plan its wall lights up beside the dock. */
export function WallViewsDock({ inline = false }: { inline?: boolean }) {
  const { t } = useTranslation();
  const run = useImportDock((s) => s.run);
  const onPlan = useFloorMapStore((s) => s.viewMode === 'floor');
  const waiting = useDrawingHandoff((s) => s.queue.some((d) => d.folder));
  const [othersOpen, setOthersOpen] = useState(false);
  const index = run?.index ?? 0;
  const done = run ? runDone(run) : false;
  const fit = run && !done ? wallOfView(run, index) : null;

  useEffect(() => setOthersOpen(false), [index]);
  // In the wall view, the view in hand's wall is the one shown: the panel never asks about one wall beside another.
  const viewMode = useFloorMapStore((s) => s.viewMode);
  useEffect(() => {
    const r = useImportDock.getState().run;
    // A wall already asked to open (Öppna väggen) goes first: a peek now would take its place.
    if (!inline || viewMode !== 'elevation' || !r || !fit || useEditorUiStore.getState().pendingWallImport) return;
    openViewWall(r, r.index, fit, { peek: true });
  }, [inline, viewMode, fit]);
  // Every view answered, nothing after it, and back on the plan: the sheet is done, nothing to continue to.
  useEffect(() => {
    if (done && !waiting && onPlan && !inline) useImportDock.getState().endRun();
  }, [done, waiting, onPlan, inline]);

  // The view's wall lit on the plan, framed with its room to the right of the dock.
  const wallId = fit?.wallId ?? null;
  const roomId = fit?.roomShapeId ?? null;
  useEffect(() => {
    if (!onPlan || inline) return;
    const ui = useEditorUiStore.getState();
    ui.setQuestionTarget(wallId);
    if (wallId) frameBesideDock(boxOf([wallId, ...(roomId ? [roomId] : [])]), 0.6);
    return () => useEditorUiStore.getState().setQuestionTarget(null);
  }, [wallId, roomId, onPlan, inline]);

  const direction = (d: string) => t(`floormap.drawingImport.facing.${d}`);
  const wallWords = (f: WallFit) =>
    t('floormap.drawingImport.wallIn', 'Väggen åt {{direction}} i {{room}}, {{mm}} mm', {
      direction: direction(f.direction),
      room: f.roomName ?? t('floorDetails.unnamed', 'Rum utan namn'),
      mm: mmText(f.lengthMm),
    });

  const outcomes = useMemo(() => {
    if (!run) return [];
    return run.views.map((v, i) => {
      const f = wallOfView(run, i);
      const o = run.outcome[i];
      return {
        i,
        text: o === 'laid' && f
          ? t('importDock.viewLaid', 'Vy {{n}} ligger på {{wall}}', { n: i + 1, wall: wallWords(f).charAt(0).toLowerCase() + wallWords(f).slice(1) })
          : t('importDock.viewSkipped', 'Vy {{n}} hoppades över', { n: i + 1 }),
      };
    });
    // wallWords reads t only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, t]);

  if (!run) return null;
  // On the plan the dock shows only between walls; in the wall view the wall's own question takes over.
  const view = run.views[index];
  const { candidates, suggest } = view.walls;
  const others = candidates.filter((c) => c.wallId !== fit?.wallId);
  const goTo = useImportDock.getState().goTo;
  const continueLabel = waiting ? t('importDock.continue', 'Fortsätt importen') : t('importDock.finish', 'Klar med väggvyerna');

  const title = done
    ? t('importDock.viewsDone', 'Bladets väggvyer är klara')
    : !candidates.length
    ? t('floormap.drawingImport.noRooms', 'Planen har inga rum med väggar än. Lägg in planritningen först, så hittar jag väggarna vyerna hör till.')
    : fit
    ? fit.fits
      ? t('floormap.drawingImport.fitsWall', 'Passar väggen åt {{direction}} i {{room}} ({{mm}} mm)', {
          direction: direction(fit.direction),
          room: fit.roomName ?? t('floorDetails.unnamed', 'Rum utan namn'),
          mm: mmText(fit.lengthMm),
        })
      : t('floormap.drawingImport.nearestWall', 'Närmast: väggen åt {{direction}} i {{room}}, {{mm}} mm (skiljer {{off}} %)', {
          direction: direction(fit.direction),
          room: fit.roomName ?? t('floorDetails.unnamed', 'Rum utan namn'),
          mm: mmText(fit.lengthMm),
          off: Math.round(fit.off * 100),
        })
    : t('floormap.drawingImport.whichWall', 'Ingen vägg är lika bred som vyn. Vilken vägg är det?');

  const wallRow = (f: WallFit) => (
    <li key={f.wallId} className="flex items-center justify-between gap-3 py-1.5 text-xs" data-testid="elevation-sheet-candidate">
      <span className="min-w-0 text-gray-600">
        {wallWords(f)}
        {!f.fits && ` ${t('floormap.drawingImport.wallOff', '(skiljer {{off}} %)', { off: Math.round(f.off * 100) })}`}
      </span>
      <Button
        size="sm"
        variant="outline"
        className="h-7 shrink-0"
        onClick={() => {
          useImportDock.getState().chooseWall(index, f.wallId);
          setOthersOpen(false);
        }}
        data-testid="elevation-sheet-open-other"
      >
        {t('importDock.thisWall', 'Den här')}
      </Button>
    </li>
  );

  return (
    <ImportDock
      testId={inline ? 'wall-views-dock' : 'vector-import-dialog'}
      whereTestId={inline ? undefined : 'vector-import-name'}
      inline={inline}
      sheet={run.sheet}
      view={{ n: index + 1, of: run.views.length }}
      title={<span data-testid="elevation-sheet-title">{title}</span>}
      // Done, the green button is the way on; the cross would only say the same thing again (blind review 22 okt).
      onClose={done ? undefined : continueImport}
      closeLabel={t('importDock.stopSheet', 'Hoppa över resten av bladet')}
      onSwipe={done ? undefined : (dir) => goTo(index + dir)}
      aside={
        !done && Object.keys(run.outcome).length > 0 ? (
          <button type="button" onClick={continueImport} className="mt-2 text-xs text-gray-600 underline decoration-gray-300 underline-offset-2 hover:text-gray-900" data-testid="import-dock-continue">
            {continueLabel} ›
          </button>
        ) : null
      }
      footer={
        done ? (
          <Button size="sm" onClick={continueImport} data-testid="import-dock-continue-primary">
            {continueLabel}
          </Button>
        ) : (
          <>
            <Button size="sm" variant="ghost" onClick={() => useImportDock.getState().settle('skipped')} data-testid="elevation-sheet-skip">
              {t('importDock.skipView', 'Hoppa över vyn')}
            </Button>
            <Button size="sm" disabled={!fit} onClick={() => fit && openViewWall(run, index, fit)} data-testid="elevation-sheet-open">
              {t('floormap.drawingImport.openWall', 'Öppna väggen')}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-3 text-sm" data-testid="elevation-sheet">
        {done ? (
          <ul className="space-y-1 text-xs text-gray-600" data-testid="elevation-sheet-outcomes">
            {outcomes.map((o) => (
              <li key={o.i}>{o.text}</li>
            ))}
          </ul>
        ) : (
          <div data-testid="elevation-sheet-view" data-wall-id={fit?.wallId ?? ''}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-gray-600">
                {t('floormap.drawingImport.viewWidth', 'Vy {{n}}, {{mm}} mm bred', { n: index + 1, mm: mmText(view.widthMm) })}
                {fit && ` · ${t('importDock.wallIs', 'väggen {{mm}} mm', { mm: mmText(fit.lengthMm) })}`}
              </p>
              <DockPager n={index + 1} total={run.views.length} onPrev={() => goTo(index - 1)} onNext={() => goTo(index + 1)} />
            </div>
            {run.outcome[index] && (
              <p className="mt-1 text-xs text-gray-400" data-testid="elevation-sheet-answered">
                {run.outcome[index] === 'laid' ? t('importDock.alreadyLaid', 'Redan lagd på väggen.') : t('importDock.alreadySkipped', 'Du hoppade över den här.')}
              </p>
            )}
            {!suggest && !run.chosenWall[index] && candidates.length > 0 && <ul className="mt-2 divide-y border-y">{candidates.map(wallRow)}</ul>}
            {fit && others.length > 0 && !othersOpen && (
              <button type="button" className="mt-2 text-xs text-gray-600 underline decoration-gray-300 underline-offset-2 hover:text-gray-900" onClick={() => setOthersOpen(true)} data-testid="elevation-sheet-other-wall">
                {t('floormap.drawingImport.otherWall', 'Fel vägg? Välj en annan')}
              </button>
            )}
            {fit && othersOpen && <ul className="mt-2 divide-y border-y">{others.map(wallRow)}</ul>}
            <p className="mt-4 text-xs text-gray-500">
              {t('importDock.openWallHint', 'Väggen öppnas med vyn inläst. Härifrån går du vidare till nästa vy.')}
            </p>
          </div>
        )}
      </div>
    </ImportDock>
  );
}
