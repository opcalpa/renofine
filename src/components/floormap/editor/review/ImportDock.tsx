/**
 * The import's review dock (BACKLOG import-review-dock-one-diff-at-a-time, Carl 22 okt): every question
 * an import asks about the drawing stands in ONE panel at the left edge, never as a modal over what it
 * is about. The drawing stays in view beside it, the thing asked about framed there (dockCamera).
 *
 * Top: where in the import you are ("Blad 2 av 3 ur mappen", the sheet, "Vy 1 av 2") and a grey row per
 * sheet still waiting, so opening a wall view never looks like the import stopped. Middle: the question,
 * scrolling. Bottom: its buttons, always in view.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RenaidaMark } from '@/components/renaida/RenaidaMark';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useFloorMapStore } from '../../store';
import { nameOf, useDrawingHandoff } from '../state/drawingHandoff';
import * as sidePanel from '@/lib/sidePanel';

/**
 * The layer tree docked on the left (wave 7 D3) steps aside while an import asks: it reads this through
 * `useLeftDockReview(open)` in lib/sidePanel. Looked up defensively until that hook is on main; a module's
 * exports are fixed per build, so the hook is called the same way on every render.
 */
const useLeftDockReview = (sidePanel as unknown as Record<string, unknown>).useLeftDockReview as ((open: boolean) => void) | undefined;

/** The plan's host for the dock, a column at the canvas's left edge (FloorMapEditor). */
export const DOCK_HOST_ID = 'rf-import-dock';

const shownName = (name: string) => name.replace(/\.(pdf|png|jpe?g|webp|heic|heif|gif)$/i, '');

/** Where in a folder this sheet is, said at the top of the dock. */
export interface DockSheet {
  name: string;
  /** Of a folder: which of how many. */
  n?: number;
  of?: number;
}

function useHost(inline: boolean): HTMLElement | null {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (inline) return;
    setHost(document.getElementById(DOCK_HOST_ID));
  }, [inline]);
  return host;
}

/** Sheets of a folder still waiting after this one, in their order. */
function useWaiting(): { n: number; name: string }[] {
  const queue = useDrawingHandoff((s) => s.queue);
  return queue.filter((d) => d.folder).map((d) => ({ n: d.folder!.n, name: shownName(nameOf(d)) }));
}

/** Horizontal swipes on a trackpad page the dock, once per gesture. */
function useSwipe(onSwipe: ((dir: -1 | 1) => void) | undefined) {
  const ref = useRef<HTMLElement | null>(null);
  const acc = useRef({ x: 0, at: 0, fired: false });
  useEffect(() => {
    const el = ref.current;
    if (!el || !onSwipe) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      const now = performance.now();
      // A pause ends the gesture: the next swipe pages again.
      if (now - acc.current.at > 250) acc.current = { x: 0, at: now, fired: false };
      acc.current.at = now;
      acc.current.x += e.deltaX;
      if (!acc.current.fired && Math.abs(acc.current.x) > 80) {
        acc.current.fired = true;
        onSwipe(acc.current.x > 0 ? 1 : -1);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: true });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onSwipe]);
  return ref;
}

export function ImportDock({
  testId,
  sheet,
  view,
  title,
  onClose,
  closeLabel,
  aside,
  children,
  footer,
  inline = false,
  onSwipe,
  whereTestId,
}: {
  testId: string;
  sheet?: DockSheet | null;
  /** The wall view of the sheet in hand: "Vy 1 av 2". */
  view?: { n: number; of: number } | null;
  /** The question's heading. */
  title: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  /** A line under the queue that always stays, e.g. "Fortsätt importen". */
  aside?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** In the wall view the dock is a column of its own layout; on the plan it goes to the plan's host. */
  inline?: boolean;
  onSwipe?: (dir: -1 | 1) => void;
  whereTestId?: string;
}) {
  const { t } = useTranslation();
  const host = useHost(inline);
  useLeftDockReview?.(true);
  const waiting = useWaiting();
  const swipeRef = useSwipe(onSwipe);
  const inFolder = !!sheet?.of && sheet.of > 1;

  const body = (
    <aside
      ref={swipeRef}
      className="pointer-events-auto relative z-20 flex min-h-0 w-80 shrink-0 flex-col self-stretch border-r bg-white shadow-xl duration-200 animate-in slide-in-from-left-8 fade-in max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:z-[210] max-md:max-h-[70vh] max-md:w-auto max-md:border-r-0 max-md:border-t"
      data-testid={testId}
      data-import-dock="true"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="border-b px-4 pb-3 pt-3.5">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1" data-testid={whereTestId}>
            {sheet && (
              <p className="text-[11px] font-medium uppercase tracking-wide text-gray-500" data-testid="import-dock-where">
                {inFolder
                  ? t('importDock.sheetOf', 'Blad {{n}} av {{of}}', { n: sheet.n, of: sheet.of })
                  : t('importDock.drawing', 'Ritning')}
              </p>
            )}
            {sheet && (
              <p className="mt-0.5 truncate text-sm font-semibold text-gray-900" data-testid="import-dock-sheet">
                {shownName(sheet.name)}
                {view && view.of > 0 && (
                  <span className="font-normal text-gray-500"> · {t('importDock.viewOf', 'Vy {{n}} av {{of}}', { n: view.n, of: view.of })}</span>
                )}
              </p>
            )}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="-mr-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900"
              aria-label={closeLabel ?? t('common.close', 'Stäng')}
              title={closeLabel}
              data-testid={`${testId}-close`}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {waiting.length > 0 && (
          <ol className="mt-2 space-y-0.5" data-testid="import-dock-queue">
            {waiting.slice(0, 3).map((w) => (
              <li key={`${w.n}:${w.name}`} className="flex items-baseline gap-2 text-xs text-gray-400" data-testid="import-dock-waiting">
                <span className="w-3 shrink-0 text-right tabular-nums">{w.n}</span>
                <span className="min-w-0 flex-1 truncate">{w.name}</span>
                <span className="shrink-0">{t('importDock.waits', 'väntar')}</span>
              </li>
            ))}
            {waiting.length > 3 && (
              <li className="pl-5 text-xs text-gray-400">{t('importDock.moreWaiting', '{{count}} till väntar', { count: waiting.length - 3 })}</li>
            )}
          </ol>
        )}
        {aside}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mb-3 flex items-start gap-2 text-sm font-medium leading-snug text-gray-900" data-testid="import-dock-title">
          <span className="mt-0.5">
            <RenaidaMark />
          </span>
          <span className="min-w-0 flex-1">{title}</span>
        </div>
        {children}
      </div>
      {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t bg-white px-4 py-3">{footer}</footer>}
    </aside>
  );

  if (inline) return body;
  if (!host) return null;
  return createPortal(body, host);
}

/** "‹ 2 av 7 ›": one question or difference at a time, the arrows (and ← →) to the others. */
export function DockPager({ n, total, onPrev, onNext, testId = 'import-dock-pager' }: { n: number; total: number; onPrev: () => void; onNext: () => void; testId?: string }) {
  const { t } = useTranslation();
  useDockArrows(onPrev, onNext, total > 1);
  if (total <= 1) return null;
  const arrow = 'flex h-7 w-7 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-gray-900 disabled:pointer-events-none disabled:opacity-30';
  return (
    <div className="flex items-center gap-1 text-xs text-gray-500" data-testid={testId}>
      <button type="button" className={arrow} onClick={onPrev} disabled={n <= 1} aria-label={t('importDock.prev', 'Förra')} data-testid={`${testId}-prev`}>
        <ChevronLeft className="h-4 w-4" />
      </button>
      <span className="min-w-[3.5rem] text-center tabular-nums" data-testid={`${testId}-count`}>
        {t('importDock.nOf', '{{n}} av {{total}}', { n, total })}
      </span>
      <button type="button" className={arrow} onClick={onNext} disabled={n >= total} aria-label={t('importDock.next', 'Nästa')} data-testid={`${testId}-next`}>
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

/** ← and → page the dock while nothing on the plan is chosen (then they move what is chosen), no field has focus and no dialog is open. */
export function useDockArrows(onPrev: () => void, onNext: () => void, active: boolean) {
  const handlers = useRef({ onPrev, onNext });
  handlers.current = { onPrev, onNext };
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable || el.getAttribute('role') === 'radio')) return;
      // A dialog over the plan (the photo shown large) owns its own arrows.
      if (el?.closest('[role="dialog"]')) return;
      if (useFloorMapStore.getState().selectedShapeIds.length > 0) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'ArrowLeft') handlers.current.onPrev();
      else handlers.current.onNext();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active]);
}
