/**
 * Wall views read from the plan's "Ladda upp en ritning": each view is matched
 * to the room wall as long as it is wide, said in words ("passar väggen åt norr
 * i Kök"), and one click opens that wall with the sheet already read — the
 * wall view's own import then lays tiles and cabinets on it. Two walls as wide
 * as the view, or the wrong one suggested: "Fel vägg? Välj en annan" lists the
 * others. No wall within 15 %: the walls are offered and none is suggested.
 */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { ElevationView } from '@/lib/vectorPlan/elevations';
import { useFloorMapStore } from '../store';
import { mmToWorld } from './core/units';
import { useEditorUiStore } from './state/uiStore';
import { sheetRoomType, wallsForViews, type WallFit } from '../elevation/sheetWalls';

const mmText = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

export function ElevationSheetChoice({ views, bytes, name, onDone }: { views: ElevationView[]; bytes: Uint8Array; name: string; onDone: () => void }) {
  const { t } = useTranslation();
  const ordered = useMemo(() => [...views].sort((a, b) => a.floorY - b.floorY || a.x0 - b.x0), [views]);
  const choices = useMemo(() => {
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    return wallsForViews(
      ordered.map((v) => ({ widthMm: v.widthMm, door: v.doors.length > 0 })),
      shapes,
      currentPlanId,
      mmToWorld(1),
      sheetRoomType(name)
    );
  }, [ordered, name]);
  const [othersFor, setOthersFor] = useState<number | null>(null);

  const open = (fit: WallFit) => {
    const ui = useEditorUiStore.getState();
    ui.setPendingWallImport({ bytes, name, wallId: fit.wallId });
    // `facing.at`: the page the view was matched to, when its wall backs more than one page of the room.
    ui.setElevationRequest({ roomShapeId: fit.roomShapeId, wallId: fit.wallId, facing: { direction: fit.direction, at: fit.at } });
    onDone();
  };

  const direction = (d: string) => t(`floormap.drawingImport.facing.${d}`);
  const wallWords = (fit: WallFit) =>
    t('floormap.drawingImport.wallIn', 'Väggen åt {{direction}} i {{room}}, {{mm}} mm', {
      direction: direction(fit.direction),
      room: fit.roomName ?? t('floorDetails.unnamed', 'Rum utan namn'),
      mm: mmText(fit.lengthMm),
    });
  const offWords = (fit: WallFit) =>
    fit.fits ? '' : ` ${t('floormap.drawingImport.wallOff', '(skiljer {{off}} %)', { off: Math.round(fit.off * 100) })}`;

  /** One wall to open, as a row: its words and an outline button. */
  const wallRow = (fit: WallFit, key: string) => (
    <li key={key} className="flex items-center justify-between gap-3 py-1 text-xs" data-testid="elevation-sheet-candidate">
      <span className="min-w-0 text-muted-foreground">{wallWords(fit)}{offWords(fit)}</span>
      <Button size="sm" variant="outline" className="h-7 shrink-0" onClick={() => open(fit)} data-testid="elevation-sheet-open-other">
        {t('floormap.drawingImport.openThisWall', 'Öppna den')}
      </Button>
    </li>
  );

  return (
    <div className="space-y-3 text-sm" data-testid="elevation-sheet">
      <p>
        {t('floormap.drawingImport.elevation', { count: ordered.length })}
      </p>
      {choices.every((c) => c.candidates.length === 0) && (
        <p className="text-muted-foreground">
          {t('floormap.drawingImport.noRooms', 'Planen har inga rum med väggar än. Lägg in planritningen först, så hittar jag väggarna vyerna hör till.')}
        </p>
      )}
      <ul className="divide-y rounded-md border">
        {ordered.map((view, i) => {
          const { candidates, suggest } = choices[i];
          const best = candidates[0];
          const others = candidates.slice(1);
          return (
            <li key={i} className="space-y-1 px-3 py-2" data-testid="elevation-sheet-view">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block">{t('floormap.drawingImport.viewWidth', 'Vy {{n}}, {{mm}} mm bred', { n: i + 1, mm: mmText(view.widthMm) })}</span>
                  {best && suggest && (
                    <span className="block text-xs text-muted-foreground">
                      {best.fits
                        ? t('floormap.drawingImport.fitsWall', 'Passar väggen åt {{direction}} i {{room}} ({{mm}} mm)', {
                            direction: direction(best.direction),
                            room: best.roomName ?? t('floorDetails.unnamed', 'Rum utan namn'),
                            mm: mmText(best.lengthMm),
                          })
                        : t('floormap.drawingImport.nearestWall', 'Närmast: väggen åt {{direction}} i {{room}}, {{mm}} mm (skiljer {{off}} %)', {
                            direction: direction(best.direction),
                            room: best.roomName ?? t('floorDetails.unnamed', 'Rum utan namn'),
                            mm: mmText(best.lengthMm),
                            off: Math.round(best.off * 100),
                          })}
                    </span>
                  )}
                  {best && !suggest && (
                    <span className="block text-xs text-muted-foreground" data-testid="elevation-sheet-ask">
                      {t('floormap.drawingImport.whichWall', 'Ingen vägg är lika bred som vyn. Vilken vägg är det?')}
                    </span>
                  )}
                </span>
                {best && suggest && (
                  <Button size="sm" variant={best.fits ? 'default' : 'outline'} className="shrink-0" onClick={() => open(best)} data-testid="elevation-sheet-open">
                    {t('floormap.drawingImport.openWall', 'Öppna väggen')}
                  </Button>
                )}
              </div>
              {best && !suggest && <ul>{candidates.map((fit, k) => wallRow(fit, `${i}:${k}`))}</ul>}
              {suggest && others.length > 0 && othersFor !== i && (
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline"
                  onClick={() => setOthersFor(i)}
                  data-testid="elevation-sheet-other-wall"
                >
                  {t('floormap.drawingImport.otherWall', 'Fel vägg? Välj en annan')}
                </button>
              )}
              {suggest && othersFor === i && <ul>{others.map((fit, k) => wallRow(fit, `${i}:${k}`))}</ul>}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        {t('floormap.drawingImport.openWallHint', 'Väggen öppnas med ritningen redan inläst. Där väljer du kakel och skåp och lägger dem på väggen.')}
      </p>
    </div>
  );
}
