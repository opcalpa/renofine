/**
 * "Ta bort allt på planen?" — asked when Delete would leave unseen things
 * behind (clearPlan.ts). One row per sort that is there, then the choices:
 * everything, only what you see, or nothing. Laid out like the room delete
 * dialog beside it, so the two read as one family.
 */

import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { EyeOff, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { clearWholePlan, deleteOnlyVisible, leftovers, useClearPlanAsk } from './clearPlan';
import { layerItemLabel } from './layers';

/** At most three names, then "+ N till". */
function names(shapes: FloorMapShape[], more: (n: number) => string): string {
  const list = [...new Set(shapes.map(layerItemLabel))];
  const shown = list.slice(0, 3).join(', ');
  return list.length > 3 ? `${shown} ${more(list.length - 3)}` : shown;
}

export function ClearPlanDialog() {
  const { t } = useTranslation();
  const visibleIds = useClearPlanAsk((s) => s.visibleIds);
  const close = useClearPlanAsk((s) => s.close);
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const cancelRef = useRef<HTMLButtonElement>(null);
  if (!visibleIds) return null;

  const left = leftovers(shapes, planId);
  const more = (n: number) => t('floormap.clearPlan.more', '+ {{count}} till', { count: n });
  const visible = visibleIds.length;
  const linkedRooms = shapes.some((s) => visibleIds.includes(s.id) && s.type === 'room' && s.roomId);
  const unseen = left.hidden.length + left.drawings.length + left.locked.length > 0;
  const rows: { key: string; text: string }[] = [];
  if (visible > 0) rows.push({ key: 'visible', text: t('floormap.clearPlan.rowVisible', '{{count}} saker du ser på planen', { count: visible }) });
  if (left.hidden.length) rows.push({ key: 'hidden', text: t('floormap.clearPlan.rowHidden', '{{count}} dolda: {{names}}', { count: left.hidden.length, names: names(left.hidden, more) }) });
  if (left.drawings.length) rows.push({ key: 'drawings', text: t('floormap.clearPlan.rowDrawings', '{{count}} ritning under planen: {{names}}', { count: left.drawings.length, names: names(left.drawings, more) }) });
  if (left.locked.length) rows.push({ key: 'locked', text: t('floormap.clearPlan.rowLocked', '{{count}} låsta: {{names}}', { count: left.locked.length, names: names(left.locked, more) }) });

  const all = () => {
    close();
    clearWholePlan();
  };
  const onlyVisible = () => {
    close();
    deleteOnlyVisible(visibleIds);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent
        size="md"
        data-testid="clear-plan-dialog"
        // Enter must never empty the plan: the quiet way out has the focus.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          cancelRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {unseen
              ? t('floormap.clearPlan.title', 'Ta bort allt på planen, även det som inte syns?')
              : t('floormap.clearPlan.titleAll', 'Ta bort allt på planen?')}
          </DialogTitle>
          <DialogDescription asChild>
            <ul className="space-y-1 pt-1 text-sm text-muted-foreground" data-testid="clear-plan-rows">
              {rows.map((r) => (
                <li key={r.key} data-testid={`clear-plan-row-${r.key}`}>
                  {r.text}
                </li>
              ))}
            </ul>
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2 pt-2">
          <Button variant="destructive" className="h-auto justify-start gap-3 py-3 text-left" onClick={all} data-testid="clear-plan-all">
            <Trash2 className="h-4 w-4 shrink-0" />
            <span className="flex min-w-0 flex-col whitespace-normal">
              <span className="font-medium">{t('floormap.clearPlan.all', 'Ta bort allt')}</span>
              <span className="text-xs opacity-90">
                {linkedRooms
                  ? t('floormap.clearPlan.allHintRooms', 'Planen blir tom. Rummen står kvar i rumslistan. Ångra tar tillbaka allt.')
                  : t('floormap.clearPlan.allHint', 'Planen blir tom. Ångra tar tillbaka allt.')}
              </span>
            </span>
          </Button>
          {visible > 0 && unseen && (
            <Button variant="outline" className="h-auto justify-start gap-3 py-3 text-left" onClick={onlyVisible} data-testid="clear-plan-visible">
              <EyeOff className="h-4 w-4 shrink-0" />
              <span className="flex min-w-0 flex-col whitespace-normal">
                <span className="font-medium">{t('floormap.clearPlan.onlyVisible', 'Bara det du ser')}</span>
                <span className="text-xs text-muted-foreground">
                  {t('floormap.clearPlan.onlyVisibleHint', 'Det dolda ligger kvar och syns i Lager.')}
                </span>
              </span>
            </Button>
          )}
          <Button ref={cancelRef} variant="ghost" onClick={close} data-testid="clear-plan-cancel">
            {t('common.cancel', 'Avbryt')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
