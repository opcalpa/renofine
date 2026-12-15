/**
 * The share icon in the planner's top bar (Carl 15 dec): one icon, a menu with two short rows. "Dela uppgift" sends a
 * job with the drawing to a tradesperson (was "Skicka till hantverkare"); "Dela ritning" makes a link to the drawing
 * (was "Dela"). Each row is there only for whoever may do it; with neither, no icon.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link2, Send, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useSendToWorker } from '../editor/useSendToWorker';
import { useOwnerProfileId } from './useOwnerProfileId';
import { SharePlanDialog } from './SharePlanDialog';

export function ShareMenu({ projectId, canSendTask }: { projectId: string; canSendTask: boolean }) {
  const { t } = useTranslation();
  const ownerId = useOwnerProfileId(projectId);
  const send = useSendToWorker(projectId);
  const [sharing, setSharing] = useState(false);
  if (!ownerId && !canSendTask) return null;
  const label = t('floormap.shareMenu.label', 'Dela');
  return (
    <>
      {/* Not modal, as the view menu: a closing modal menu swallows the next click (on the filter beside it). */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-muted-foreground" aria-label={label} title={label} data-testid="planner-share-menu">
            <Send className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8} className="z-[70] w-72">
          {canSendTask && (
            <DropdownMenuItem onSelect={() => void send.start()} disabled={send.busy} className="items-start gap-2 py-2" data-testid="planner-send-to-worker">
              <Wrench className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <span className="block text-sm">{t('floormap.shareMenu.task', 'Dela uppgift')}</span>
                <span className="block text-[11px] leading-snug text-muted-foreground">
                  {t('floormap.sendToWorker.hint', 'Hantverkaren får en länk till ritningen och dina instruktioner, på sitt språk, utan konto')}
                </span>
              </span>
            </DropdownMenuItem>
          )}
          {ownerId && (
            <DropdownMenuItem onSelect={() => setSharing(true)} className="items-start gap-2 py-2" data-testid="planner-share-link">
              <Link2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <span className="block text-sm">{t('floormap.shareMenu.drawing', 'Dela ritning')}</span>
                <span className="block text-[11px] leading-snug text-muted-foreground">
                  {t('floormap.shareMenu.drawingHint', 'En länk som visar ritningen, utan konto. Din ritning ändras bara om du säger ja.')}
                </span>
              </span>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {send.dialog}
      {sharing && ownerId && <SharePlanDialog projectId={projectId} ownerProfileId={ownerId} onClose={() => setSharing(false)} />}
    </>
  );
}
