import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { usePhotoWindow, useRoomPhotos, type PhotoWindowTarget } from './roomPhotos';

const STORAGE_KEY = 'rf-photo-window';
const MIN_W = 200;
const MAX_SCALE = 8;
/** At least this much of the window stays on screen, so it can always be dragged back. */
const KEEP = 80;

interface Frame { x: number; y: number; w: number }

const readFrame = (): Frame => {
  try {
    const f = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '') as Frame;
    if ([f.x, f.y, f.w].every((n) => typeof n === 'number' && Number.isFinite(n))) return f;
  } catch {
    // No frame saved yet: the default below.
  }
  return { x: 96, y: 140, w: 320 };
};

/**
 * One of the room's photos over the drawing, in plan, wall view and 3D alike (Carl 16 dec: "titta på köksbild och
 * redigera ritningen samtidigt"). The window is cut to the photo, moves where it is dragged and keeps the photo's
 * shape when its corner is. It never answers Esc, which belongs to the drawing tools: × closes it.
 */
export function PhotoWindow() {
  const open = usePhotoWindow((s) => s.open);
  // Leaving the planner closes it: coming back opens the drawing, not the last photo.
  useEffect(() => () => usePhotoWindow.getState().close(), []);
  return open ? <PhotoWindowBody target={open} /> : null;
}

function PhotoWindowBody({ target }: { target: PhotoWindowTarget }) {
  const { t } = useTranslation();
  const photos = useRoomPhotos(target.projectId, target.roomId)[target.kind];
  const roomName = useFloorMapStore((s) => s.shapes.find((r) => r.type === 'room' && r.roomId === target.roomId)?.name?.trim());
  const found = photos.findIndex((p) => p.id === target.photoId);
  const index = found >= 0 ? found : 0;
  const photo = photos[index];

  const [frame, setFrame] = useState<Frame>(readFrame);
  const [aspect, setAspect] = useState(4 / 3);
  const [natural, setNatural] = useState(0);
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  const winRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef(frame);
  frameRef.current = frame;

  // Fits the screen: as wide as asked, unless the photo would then reach below the window.
  const maxH = Math.max(160, window.innerHeight - 128);
  const w = Math.max(MIN_W, Math.min(frame.w, maxH * aspect, window.innerWidth - 32));
  const h = w / aspect;
  const x = Math.min(Math.max(frame.x, KEEP - w), window.innerWidth - KEEP);
  // Below the bars at the top (blind review 16 dec: dragged up under them, a grab on its label hit the bar instead),
  // and whole on screen when it fits.
  const top = (document.querySelector('[data-testid="details-panels"]')?.getBoundingClientRect().top ?? 56) + 8;
  const y = Math.max(top, Math.min(frame.y, window.innerHeight - h - 8));

  const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(frameRef.current));

  const step = useCallback(
    (d: number) => {
      if (photos.length < 2) return;
      usePhotoWindow.getState().setPhoto(photos[(index + d + photos.length) % photos.length].id);
    },
    [photos, index],
  );

  // A new photo starts whole.
  useEffect(() => setView({ s: 1, x: 0, y: 0 }), [photo?.id]);

  // The room's photos are gone (deleted elsewhere): nothing to show.
  useEffect(() => {
    if (photos.length === 0) usePhotoWindow.getState().close();
  }, [photos.length]);

  // ← → step through the photos while the pointer is over the window; anywhere else they still nudge the selection.
  // Asks the browser where the pointer is on each key, so a missed pointerleave never keeps the arrows from the drawing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (!winRef.current?.matches(':hover')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [step]);

  const zoomAt = useCallback((px: number, py: number, next: (s: number) => number) => {
    setView((v) => {
      const s = Math.min(MAX_SCALE, Math.max(1, next(v.s)));
      if (s === 1) return { s: 1, x: 0, y: 0 };
      const k = s / v.s;
      const bw = boxRef.current?.clientWidth ?? 0;
      const bh = boxRef.current?.clientHeight ?? 0;
      const clamp = (n: number, size: number) => Math.min(0, Math.max(size - size * s, n));
      return { s, x: clamp(px - (px - v.x) * k, bw), y: clamp(py - (py - v.y) * k, bh) };
    });
  }, []);

  // Wheel and trackpad pinch zoom the photo, never the drawing under it (needs a non-passive listener).
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const r = el.getBoundingClientRect();
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.006 : 0.0012));
      zoomAt(e.clientX - r.left, e.clientY - r.top, (s) => s * f);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  /** Drags the window, or the photo inside it when it is zoomed in. */
  const drag = (e: ReactPointerEvent, mode: 'move' | 'pan' | 'size') => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const start = { cx: e.clientX, cy: e.clientY, frame: { x, y, w }, view };
    const onMove = (m: PointerEvent) => {
      const dx = m.clientX - start.cx;
      const dy = m.clientY - start.cy;
      if (mode === 'move') setFrame({ ...start.frame, x: start.frame.x + dx, y: start.frame.y + dy });
      else if (mode === 'size') setFrame({ ...start.frame, w: Math.max(MIN_W, start.frame.w + dx) });
      else {
        const v = start.view;
        const minX = w - w * v.s;
        const minY = h - h * v.s;
        setView({ s: v.s, x: Math.min(0, Math.max(minX, v.x + dx)), y: Math.min(0, Math.max(minY, v.y + dy)) });
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (mode !== 'pan') save();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (!photo) return null;
  const chrome = 'opacity-0 transition-opacity group-hover:opacity-100';
  const pill = 'rounded bg-white/90 text-gray-700 hover:text-gray-950';

  return (
    <div
      ref={winRef}
      className="group fixed z-[48] select-none overflow-hidden border border-gray-300 bg-white"
      style={{ left: x, top: y, width: w, height: h }}
      onContextMenu={(e) => e.stopPropagation()}
      data-testid="photo-window"
    >
      <div
        ref={boxRef}
        className={`h-full w-full ${view.s > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-move'}`}
        onPointerDown={(e) => drag(e, view.s > 1 ? 'pan' : 'move')}
        onDoubleClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const full = natural > 0 ? Math.max(2, natural / w) : 2;
          zoomAt(e.clientX - r.left, e.clientY - r.top, (s) => (s > 1 ? 1 : full));
        }}
        title={t('photos.window.hint', 'Dra flyttar · scrolla zoomar · dubbelklick visar 100 %')}
      >
        <img
          src={photo.url}
          alt={photo.caption ?? ''}
          draggable={false}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth && img.naturalHeight) {
              setAspect(img.naturalWidth / img.naturalHeight);
              setNatural(img.naturalWidth);
            }
          }}
          className="h-full w-full origin-top-left"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
          data-testid="photo-window-image"
        />
      </div>

      <div className={`pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-1.5 ${chrome}`}>
        <span className={`pointer-events-auto cursor-move px-1.5 py-0.5 text-[11px] ${pill}`} onPointerDown={(e) => drag(e, 'move')} data-testid="photo-window-caption">
          {[roomName, photos.length > 1 ? t('photos.window.count', '{{n}} av {{count}}', { n: index + 1, count: photos.length }) : null].filter(Boolean).join(' · ')}
        </span>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => usePhotoWindow.getState().close()}
          aria-label={t('common.close', 'Stäng')}
          title={t('common.close', 'Stäng')}
          className={`pointer-events-auto p-1 ${pill}`}
          data-testid="photo-window-close"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {photos.length > 1 &&
        ([-1, 1] as const).map((d) => (
          <button
            key={d}
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={() => step(d)}
            aria-label={d < 0 ? t('photos.zoom.prev', 'Föregående foto') : t('photos.zoom.next', 'Nästa foto')}
            className={`absolute top-1/2 -translate-y-1/2 ${d < 0 ? 'left-1.5' : 'right-1.5'} rounded-full bg-white/90 p-1 text-gray-700 hover:text-gray-950 ${chrome}`}
            data-testid={d < 0 ? 'photo-window-prev' : 'photo-window-next'}
          >
            {d < 0 ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        ))}

      {/* Zoomed in, a drag moves the photo and not the window: the pill says so, and takes it back to whole. */}
      {view.s > 1 && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onClick={() => setView({ s: 1, x: 0, y: 0 })}
          className={`absolute bottom-1.5 left-1.5 px-1.5 py-0.5 text-[11px] ${pill}`}
          data-testid="photo-window-whole"
        >
          {t('photos.window.whole', '{{pct}} % · Hela fotot', { pct: Math.round(view.s * 100) })}
        </button>
      )}

      <div
        className={`absolute bottom-0 right-0 flex h-5 w-5 cursor-nwse-resize items-center justify-center rounded-tl bg-white/90 ${chrome}`}
        onPointerDown={(e) => drag(e, 'size')}
        title={t('photos.window.resize', 'Dra för att ändra storlek')}
        data-testid="photo-window-resize"
      >
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-gray-600" aria-hidden>
          <path d="M15 6 L6 15 M15 11 L11 15" stroke="currentColor" strokeWidth="1" fill="none" />
        </svg>
      </div>
    </div>
  );
}
