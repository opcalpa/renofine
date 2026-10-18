/**
 * Wall views read from the plan's "Ladda upp en ritning": each view is matched
 * to the room wall as long as it is wide, said in words ("passar väggen åt norr
 * i Kök"), and one click opens that wall with the sheet already read — the
 * wall view's own import then lays tiles and cabinets on it.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { ElevationView } from '@/lib/vectorPlan/elevations';
import { useFloorMapStore } from '../store';
import { mmToWorld } from './core/units';
import { useEditorUiStore } from './state/uiStore';
import { wallsForViews } from '../elevation/sheetWalls';

const mmText = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

export function ElevationSheetChoice({ views, bytes, name, onDone }: { views: ElevationView[]; bytes: Uint8Array; name: string; onDone: () => void }) {
  const { t } = useTranslation();
  const ordered = useMemo(() => [...views].sort((a, b) => a.floorY - b.floorY || a.x0 - b.x0), [views]);
  const fits = useMemo(() => {
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    return wallsForViews(ordered.map((v) => ({ widthMm: v.widthMm, door: v.doors.length > 0 })), shapes, currentPlanId, mmToWorld(1));
  }, [ordered]);

  const open = (i: number) => {
    const fit = fits[i];
    if (!fit) return;
    const ui = useEditorUiStore.getState();
    ui.setPendingWallImport({ bytes, name, wallId: fit.wallId });
    ui.setElevationRequest({ roomShapeId: fit.roomShapeId, wallId: fit.wallId });
    onDone();
  };

  const direction = (d: string) => t(`floormap.drawingImport.facing.${d}`);

  return (
    <div className="space-y-3 text-sm" data-testid="elevation-sheet">
      <p>
        {t('floormap.drawingImport.elevation', { count: ordered.length })}
      </p>
      {fits.every((f) => !f) && (
        <p className="text-muted-foreground">
          {t('floormap.drawingImport.noRooms', 'Planen har inga rum med väggar än. Lägg in planritningen först, så hittar jag väggarna vyerna hör till.')}
        </p>
      )}
      <ul className="divide-y rounded-md border">
        {ordered.map((view, i) => {
          const fit = fits[i];
          return (
            <li key={i} className="flex items-center justify-between gap-3 px-3 py-2" data-testid="elevation-sheet-view">
              <span className="min-w-0">
                <span className="block">{t('floormap.drawingImport.viewWidth', 'Vy {{n}}, {{mm}} mm bred', { n: i + 1, mm: mmText(view.widthMm) })}</span>
                {fit && (
                  <span className="block text-xs text-muted-foreground">
                    {fit.fits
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
                        })}
                  </span>
                )}
              </span>
              {fit && (
                <Button size="sm" variant={fit.fits ? 'default' : 'outline'} className="shrink-0" onClick={() => open(i)} data-testid="elevation-sheet-open">
                  {t('floormap.drawingImport.openWall', 'Öppna väggen')}
                </Button>
              )}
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
