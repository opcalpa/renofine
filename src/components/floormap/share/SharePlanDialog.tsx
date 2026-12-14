/**
 * "Dela ritningen": one link per project that anyone can open to look at the drawing, never change it.
 * Where it starts (view and room) is written into the address at once, and on the link for a bare address.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Copy, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { analytics, AnalyticsEvents } from '@/lib/analytics';
import { useFloorMapStore } from '../store';
import {
  PLAN_LINK_VIEWS,
  closePlanLink,
  createPlanLink,
  fetchOpenPlanLink,
  planLinkUrl,
  updatePlanLinkStart,
  type PlanLinkView,
  type PlanShareLink,
} from '@/services/planShareLinks';

const ANY_ROOM = '__any__';

const VIEW_LABEL: Record<PlanLinkView, string> = {
  plan: 'planShare.views.plan',
  wall: 'planShare.views.wall',
  '3d': 'planShare.views.3d',
  walk: 'planShare.views.walk',
};

const dayDiff = (iso: string) => {
  const then = new Date(iso);
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((start(new Date()) - start(then)) / 86_400_000);
};

interface SharePlanDialogProps {
  projectId: string;
  ownerProfileId: string;
  onClose: () => void;
}

export function SharePlanDialog({ projectId, ownerProfileId, onClose }: SharePlanDialogProps) {
  const { t, i18n } = useTranslation();
  const [link, setLink] = useState<PlanShareLink | null>(null);
  const [state, setState] = useState<'loading' | 'open' | 'closed' | 'failed'>('loading');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<PlanLinkView>('plan');
  const [room, setRoom] = useState<string | null>(null);

  const shapes = useFloorMapStore((s) => s.shapes);
  const currentPlanId = useFloorMapStore((s) => s.currentPlanId);
  const roomNames = useMemo(() => {
    const names = shapes
      .filter((s) => s.type === 'room' && s.name?.trim() && (!currentPlanId || !s.planId || s.planId === currentPlanId))
      .map((s) => (s.name ?? '').trim());
    return [...new Set(names)].sort((a, b) => a.localeCompare(b, i18n.language));
  }, [shapes, currentPlanId, i18n.language]);

  const takeLink = (next: PlanShareLink) => {
    setLink(next);
    setView(next.startView);
    setRoom(next.startRoom);
    setState('open');
  };

  const openOrCreate = async () => {
    setState('loading');
    try {
      const existing = await fetchOpenPlanLink(projectId);
      if (existing) {
        takeLink(existing);
        return;
      }
      const created = await createPlanLink(projectId, ownerProfileId);
      analytics.capture(AnalyticsEvents.PLAN_LINK_CREATED, { project_id: projectId });
      takeLink(created);
    } catch (error) {
      console.error('Share link failed:', error);
      toast.error(t('planShare.loadFailed'));
      setState('failed');
    }
  };

  useEffect(() => {
    void openOrCreate();
    // Once per opening of the dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const url = link ? planLinkUrl(window.location.origin, link.token, view, room) : '';

  const choose = (nextView: PlanLinkView, nextRoom: string | null) => {
    setView(nextView);
    setRoom(nextRoom);
    if (!link) return;
    updatePlanLinkStart(link.id, nextView, nextRoom).catch((error) => {
      // The address still carries the choice; only a bare link would start elsewhere.
      console.error('Share link start not saved:', error);
    });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t('planShare.copied'));
    } catch {
      toast.error(t('planShare.copyFailed'));
    }
  };

  const close = async () => {
    if (!link) return;
    setBusy(true);
    try {
      await closePlanLink(link.id);
      setLink(null);
      setState('closed');
    } catch (error) {
      console.error('Close share link failed:', error);
      toast.error(t('planShare.closeFailed'));
    } finally {
      setBusy(false);
    }
  };

  const openedLine = () => {
    if (!link || link.openedCount === 0 || !link.lastOpenedAt) return t('planShare.neverOpened');
    const days = dayDiff(link.lastOpenedAt);
    const when =
      days <= 0
        ? t('planShare.today')
        : days === 1
          ? t('planShare.yesterday')
          : new Date(link.lastOpenedAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' });
    return t('planShare.opened', { count: link.openedCount, when });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="md" className="z-[90]" overlayClassName="z-[85]" data-testid="share-plan-dialog">
        <DialogHeader>
          <DialogTitle>{t('planShare.title')}</DialogTitle>
          <DialogDescription>{t('planShare.body')}</DialogDescription>
        </DialogHeader>

        {state === 'loading' && (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {state === 'failed' && (
          <div className="flex flex-col items-start gap-3 py-2">
            <p className="text-sm text-muted-foreground">{t('planShare.loadFailed')}</p>
            <Button variant="outline" onClick={() => void openOrCreate()}>
              {t('planShare.retry')}
            </Button>
          </div>
        )}

        {state === 'closed' && (
          <div className="flex flex-col items-start gap-3 py-2" data-testid="share-plan-closed">
            <p className="text-sm text-muted-foreground">{t('planShare.closed')}</p>
            <Button onClick={() => void openOrCreate()}>{t('planShare.createNew')}</Button>
          </div>
        )}

        {state === 'open' && link && (
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{t('planShare.startIn')}</span>
              <div className="grid grid-cols-4 gap-1 rounded-lg bg-muted/50 p-1" role="group">
                {PLAN_LINK_VIEWS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => choose(v, room)}
                    aria-pressed={view === v}
                    data-testid={`share-view-${v}`}
                    className={cn(
                      'h-8 min-w-0 truncate rounded-md px-1 text-xs transition-colors',
                      view === v ? 'bg-background text-foreground ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {t(VIEW_LABEL[v])}
                  </button>
                ))}
              </div>
            </div>

            {roomNames.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">{t('planShare.inRoom')}</span>
                <Select value={room ?? ANY_ROOM} onValueChange={(value) => choose(view, value === ANY_ROOM ? null : value)}>
                  <SelectTrigger data-testid="share-room">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[95]">
                    <SelectItem value={ANY_ROOM}>{t('planShare.anyRoom')}</SelectItem>
                    {roomNames.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <Input
                readOnly
                value={url}
                aria-label={t('planShare.linkLabel')}
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono text-xs"
                data-testid="share-plan-url"
              />
              <Button onClick={() => void copy()} className="gap-2" data-testid="share-plan-copy">
                <Copy className="h-4 w-4" />
                {t('planShare.copy')}
              </Button>
              <p className="text-xs text-muted-foreground" data-testid="share-plan-opened">
                {openedLine()}
              </p>
            </div>

            <div className="flex flex-col items-start gap-1 border-t border-border pt-3">
              <Button
                variant="ghost"
                size="sm"
                className="-ml-2 text-destructive hover:text-destructive"
                onClick={() => void close()}
                disabled={busy}
                data-testid="share-plan-close-link"
              >
                {t('planShare.close')}
              </Button>
              <p className="text-xs text-muted-foreground">{t('planShare.closeHint')}</p>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
