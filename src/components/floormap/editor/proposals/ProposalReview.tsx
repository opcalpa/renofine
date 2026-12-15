/**
 * The owner's side (beslut-fable-2026-12-15-foresla-andringar § 3): what people with the link changed waits in the top
 * bar ("Anna har ändrat 3 saker", gone when nothing waits), and opens as the left dock: one change at a time, the new
 * part solid blue over the drawing and the old one dashed, Godkänn or Avvisa. Approving is an ordinary step of the
 * drawing (Ångra takes it back); nothing changes until the owner says so.
 */

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { create } from 'zustand';
import { analytics, AnalyticsEvents } from '@/lib/analytics';
import { fetchPlanProposals, rejectPlanEdit, type PlanProposal } from '@/services/planProposals';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape } from '../../types';
import { commit, undo } from '../core/executor';
import { hoverOutline } from '../tools/hoverTarget';
import { partBounds, type PlanChange } from '../versions/planDiff';
import { DOCK_HOST_ID, DockPager } from '../review/ImportDock';
import { frameBesideDock } from '../review/dockCamera';
import { useImportDock } from '../review/dockState';
import type { Ghost } from '../review/revisionDiffs';
import { mmToWorld } from '../core/units';
import { applyEdits, carriedEdit, editPatches, fingerprint, isSettled, type EditConflict } from './shapeEdits';
import { groupEdits, type EditGroup } from './editGroups';
import { whose } from './names';

interface ReviewState {
  proposals: PlanProposal[];
  open: boolean;
  /** The change in hand, by its group key, so the place holds while others are decided. */
  at: string | null;
  view: 'before' | 'after';
  set: (s: Partial<Omit<ReviewState, 'set'>>) => void;
}

const useReview = create<ReviewState>((set) => ({ proposals: [], open: false, at: null, view: 'after', set: (s) => set(s) }));

export interface PendingChange {
  proposal: PlanProposal;
  group: EditGroup;
  conflicts: EditConflict[];
  /** The drawing with this proposal's pending edits laid on: where its new parts are. */
  mine: FloorMapShape[];
}

/** Every change still waiting, the owner's drawing as it is now; an approved edit is no longer different, so it is gone. */
export function pendingChanges(proposals: readonly PlanProposal[], current: readonly FloorMapShape[]): PendingChange[] {
  const out: PendingChange[] = [];
  for (const proposal of proposals) {
    // Settled is judged on what approving carries: a field the owner's drawing keeps (roomId) never blocks it.
    const pending = proposal.edits.filter((e) => {
      const carried = carriedEdit(e);
      return carried && !isSettled(current, carried) && proposal.rejected[e.id] !== fingerprint(e);
    });
    if (pending.length === 0) continue;
    const mine = applyEdits(current, pending, 'mine').shapes;
    for (const group of groupEdits(current, mine, pending)) {
      out.push({ proposal, group, conflicts: applyEdits(current, group.edits, 'theirs').conflicts, mine });
    }
  }
  return out;
}

function usePending(): PendingChange[] {
  const proposals = useReview((s) => s.proposals);
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  return useMemo(() => {
    const own = shapes.filter((s) => !s.planId || s.planId === planId);
    return pendingChanges(proposals.filter((p) => p.planId === planId), own);
  }, [proposals, shapes, planId]);
}

/** The proposals of the plan on screen: when it opens, when the tab comes back, and every minute. */
function useProposalLoader() {
  const planId = useFloorMapStore((s) => s.currentPlanId);
  useEffect(() => {
    if (!planId) return;
    let alive = true;
    const load = () =>
      fetchPlanProposals(planId)
        .then((proposals) => alive && useReview.getState().set({ proposals }))
        .catch(() => undefined);
    void load();
    const timer = window.setInterval(load, 60_000);
    const onFocus = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onFocus);
      useReview.getState().set({ proposals: [], open: false, at: null });
    };
  }, [planId]);
}

/** "Anna har ändrat 3 saker": in the owner's top bar while something waits. */
export function ProposalsPill() {
  const { t } = useTranslation();
  const pending = usePending();
  const open = useReview((s) => s.open);
  if (pending.length === 0) return null;
  const authors = new Set(pending.map((p) => p.proposal.id));
  const label =
    authors.size === 1
      ? t('proposals.owner.pillOne', { name: pending[0].proposal.authorName || t('proposals.guest.someone', 'Någon'), count: pending.length, defaultValue: '{{name}} har ändrat {{count}} saker' })
      : t('proposals.owner.pillMany', { count: pending.length, defaultValue: '{{count}} ändringar väntar' });
  return (
    <button
      type="button"
      onClick={() => useReview.getState().set({ open: !open })}
      className="flex h-9 shrink-0 items-center gap-2 rounded-full bg-blue-50 px-3 text-sm font-medium text-blue-800 hover:bg-blue-100"
      data-testid="proposals-pill"
    >
      <span className="h-2 w-2 rounded-full bg-blue-600" />
      <span className="max-w-[16rem] truncate">{label}</span>
    </button>
  );
}

/** A part said for the owner: "en vägg", "3-sits soffa", "rummet Kök". */
function partWords(change: PlanChange, t: ReturnType<typeof useTranslation>['t']): string {
  const shape = change.after ?? change.before;
  const name = shape?.name?.trim();
  if (change.part === 'object' && name) return name;
  if (change.part === 'room' && name) return t('proposals.owner.part.namedRoom', 'rummet {{name}}', { name });
  return t(`proposals.owner.part.${change.part}`, change.part);
}

function centerOf(shape: FloorMapShape | undefined, pool: readonly FloorMapShape[]) {
  const b = shape ? partBounds(shape, pool) : null;
  return b ? { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 } : null;
}

function describe(item: PendingChange, current: readonly FloorMapShape[], t: ReturnType<typeof useTranslation>['t']) {
  const [main, ...rest] = item.group.changes;
  const title = t(`proposals.owner.verb.${main.change}`, { part: partWords(main, t), defaultValue: '{{part}}' });
  const lines: string[] = [];
  if (main.change === 'moved') {
    const a = centerOf(main.before, current);
    const b = centerOf(main.after, item.mine);
    if (a && b) lines.push(t('proposals.owner.movedBy', '{{mm}} mm från där den står', { mm: Math.round(Math.hypot(b.x - a.x, b.y - a.y) / mmToWorld(1)).toLocaleString('sv-SE') }));
  }
  if (rest.length) lines.push(t('proposals.owner.with', 'Med {{parts}}', { parts: rest.map((c) => partWords(c, t)).join(', ') }));
  if (item.conflicts.length) lines.push(t('proposals.owner.conflict', 'Du har också ändrat det här sedan dess.'));
  return { title, lines };
}

function ghostsOf(item: PendingChange, current: FloorMapShape[], view: 'before' | 'after'): Ghost[] {
  const ghosts: Ghost[] = [];
  for (const c of item.group.changes) {
    const before = c.before && current.find((s) => s.id === c.id);
    const was = before ? hoverOutline(before, current) : null;
    if (was && was.length > 1) ghosts.push({ points: was, closed: before?.type !== 'wall' || was.length > 2, tone: 'before' });
    if (view === 'after' && c.after) {
      const now = hoverOutline(c.after, item.mine);
      if (now && now.length > 1) ghosts.push({ points: now, closed: true, tone: 'after' });
    }
  }
  return ghosts;
}

/** The left dock: one change at a time. Mounted in the owner's plan view. */
export function ProposalReview() {
  useProposalLoader();
  const { t, i18n } = useTranslation();
  const pending = usePending();
  const { open, at, view } = useReview();
  const host = typeof document !== 'undefined' ? document.getElementById(DOCK_HOST_ID) : null;
  const [, rerender] = useState(0);
  // The dock's host is drawn by the editor: once it exists, draw into it.
  useEffect(() => {
    if (open && !host) rerender((n) => n + 1);
  }, [open, host]);

  const index = Math.max(0, pending.findIndex((p) => p.group.key === at));
  const item = open ? pending[index] : undefined;

  useEffect(() => {
    if (open && pending.length === 0) useReview.getState().set({ open: false, at: null });
  }, [open, pending.length]);

  useEffect(() => {
    if (!item) {
      useImportDock.getState().setGhost(null);
      return;
    }
    const current = useFloorMapStore.getState().shapes;
    const ghosts = ghostsOf(item, current, view);
    useImportDock.getState().setGhost(ghosts.length ? ghosts : null);
    const pts = ghosts.flatMap((g) => g.points);
    if (pts.length) {
      const pad = mmToWorld(1500);
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      frameBesideDock({ minX: Math.min(...xs) - pad, minY: Math.min(...ys) - pad, maxX: Math.max(...xs) + pad, maxY: Math.max(...ys) + pad }, 0.8);
    }
    // Framed once per change, not on every redraw of the plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.group.key, item?.proposal.id, view, open]);
  useEffect(() => () => useImportDock.getState().setGhost(null), []);

  if (!item || !host) return null;
  const author = item.proposal.authorName || t('proposals.guest.someone', 'Någon');
  const ofAuthor = pending.filter((p) => p.proposal.id === item.proposal.id);
  const { title, lines } = describe(item, useFloorMapStore.getState().shapes, t);
  const go = (step: number) => {
    const next = pending[(index + step + pending.length) % pending.length];
    useReview.getState().set({ at: next.group.key, view: 'after' });
  };
  /** The next change after this one, so the place holds when this one leaves the list. */
  const nextKey = () => (pending.length > 1 ? pending[(index + 1) % pending.length].group.key : null);

  const approve = (items: PendingChange[], takeMine: boolean) => {
    const shapes = useFloorMapStore.getState().shapes;
    const keys = new Set(takeMine ? items.flatMap((i) => i.conflicts.map((c) => `${c.id}:${c.field}`)) : []);
    const patches = editPatches(shapes, items.flatMap((i) => i.group.edits), keys);
    if (patches.length === 0) return;
    useReview.getState().set({ at: items.length === 1 ? nextKey() : null });
    commit(t('proposals.owner.approveStep', 'Godkänn ändring'), patches);
    analytics.capture(AnalyticsEvents.PLAN_PROPOSAL_DECIDED, { decision: 'approved', changes: items.length });
    toast.success(items.length === 1 ? t('proposals.owner.approved', '{{title}}: godkänd', { title }) : t('proposals.owner.approvedAll', { count: items.length, defaultValue: '{{count}} godkända' }), {
      action: { label: t('common.undo', 'Ångra'), onClick: () => void undo() },
    });
  };

  const reject = async (keepOwnersPart: boolean) => {
    const edits = item.group.edits;
    const proposal = item.proposal;
    if (keepOwnersPart) approve([item], false);
    const rejected = { ...proposal.rejected, ...Object.fromEntries(edits.map((e) => [e.id, fingerprint(e)])) };
    const update = (r: Record<string, string>) =>
      useReview.getState().set({ proposals: useReview.getState().proposals.map((p) => (p.id === proposal.id ? { ...p, rejected: r } : p)) });
    if (!keepOwnersPart) useReview.getState().set({ at: nextKey() });
    update(rejected);
    try {
      await Promise.all(edits.map((e) => rejectPlanEdit(proposal.id, e.id, fingerprint(e))));
      analytics.capture(AnalyticsEvents.PLAN_PROPOSAL_DECIDED, { decision: keepOwnersPart ? 'kept_own' : 'rejected', changes: 1 });
      if (!keepOwnersPart) {
        toast(t('proposals.owner.rejected', '{{title}}: avvisad', { title }), {
          action: {
            label: t('common.undo', 'Ångra'),
            onClick: () => {
              update(proposal.rejected);
              void Promise.all(edits.map((e) => rejectPlanEdit(proposal.id, e.id, proposal.rejected[e.id] ?? null)));
            },
          },
        });
      }
    } catch (error) {
      console.error('Rejecting the change failed:', error);
      update(proposal.rejected);
      toast.error(t('proposals.owner.rejectFailed', 'Det gick inte att avvisa just nu. Försök igen.'));
    }
  };

  const conflict = item.conflicts.length > 0;
  const tab = (on: boolean) => cn('h-8 flex-1 rounded-md text-xs', on ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900');

  return createPortal(
    <aside
      className="pointer-events-auto relative z-20 flex min-h-0 w-80 shrink-0 flex-col self-stretch border-r bg-white shadow-xl duration-200 animate-in slide-in-from-left-8 fade-in max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:z-[210] max-md:max-h-[70vh] max-md:w-auto max-md:border-r-0 max-md:border-t"
      data-testid="proposal-dock"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900">
          {t('proposals.owner.dockTitle', '{{whose}} ändringar', { whose: whose(author, i18n.language) })}
        </p>
        <DockPager n={index + 1} total={pending.length} onPrev={() => go(-1)} onNext={() => go(1)} testId="proposal-pager" />
        <button
          type="button"
          onClick={() => useReview.getState().set({ open: false })}
          className="-mr-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900"
          aria-label={t('common.close', 'Stäng')}
          data-testid="proposal-dock-close"
        >
          <X className="h-4 w-4" />
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold leading-snug text-gray-900" data-testid="proposal-title">{title}</h2>
          {lines.map((line) => (
            <p key={line} className="text-sm leading-snug text-gray-700">{line}</p>
          ))}
        </div>
        <div className="flex gap-1 rounded-lg bg-gray-100 p-1">
          <button type="button" className={tab(view === 'before')} onClick={() => useReview.getState().set({ view: 'before' })} data-testid="proposal-before">
            {t('proposals.owner.before', 'Före')}
          </button>
          <button type="button" className={tab(view === 'after')} onClick={() => useReview.getState().set({ view: 'after' })} data-testid="proposal-after">
            {t('proposals.owner.after', 'Efter')}
          </button>
        </div>
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => approve([item], conflict)} data-testid="proposal-approve">
            {conflict ? t('proposals.owner.takeTheirs', 'Ta {{whose}}', { whose: whose(author, i18n.language) }) : t('proposals.owner.approve', 'Godkänn')}
          </Button>
          <Button variant="secondary" className="flex-1" onClick={() => void reject(conflict)} data-testid="proposal-reject">
            {conflict ? t('proposals.owner.keepMine', 'Behåll mitt') : t('proposals.owner.reject', 'Avvisa')}
          </Button>
        </div>
        {ofAuthor.length > 1 && (
          <button type="button" className="h-10 text-sm font-medium text-primary hover:underline" onClick={() => approve(ofAuthor, false)} data-testid="proposal-approve-all">
            {t('proposals.owner.approveAll', { count: ofAuthor.length, defaultValue: 'Godkänn alla {{count}}' })}
          </button>
        )}
      </div>
    </aside>,
    host,
  );
}
