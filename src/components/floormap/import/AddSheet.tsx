/**
 * Lägg in, the sorted sheet (canvas "Lägg in, dator", Carl 26 nov): what was added, in heaps that say what
 * each becomes. The sure in one go, the unsure camera photos as one question with the pictures; tap a heap to
 * move it or take it out. Lägg in N sends each heap down the road it already has.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useLocation } from 'react-router-dom';
import { projectOfPath, useAddStore } from './addStore';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from '../editor/state/uiStore';
import { useDrawingHandoff } from '../editor/state/drawingHandoff';
import { PhotoZoom } from '../photos/PhotoZoom';
import { sortAdded, type AddedFile, type AddedKind } from './sortAdded';
import { SaveDrawingDialog } from '@/components/demo/SaveDrawingDialog';
import { READ_ALL_UP_TO } from '../photos/pick/pickPhotos';
import { openAdded, pickedFiles } from './addedFiles';

const HEAPS: Exclude<AddedKind, 'unsure'>[] = ['drawing', 'photos', 'receipt'];

function Thumb({ file, size, zoomable = false }: { file: File; size: number; zoomable?: boolean }) {
  const { t } = useTranslation();
  const [zoomed, setZoomed] = useState(false);
  const url = useMemo(() => (file.type.startsWith('image/') && !/hei[cf]/i.test(file.type) ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  if (!url)
    return (
      <span className="flex shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground ring-2 ring-background" style={{ width: size, height: size }}>
        <FileText className="h-4 w-4" />
      </span>
    );
  const img = <img src={url} alt="" className={cn('shrink-0 rounded-md object-cover ring-2 ring-background', zoomable && 'cursor-zoom-in')} style={{ width: size, height: size }} />;
  if (!zoomable) return img;
  return (
    <>
      <button type="button" onClick={() => setZoomed(true)} title={t('photos.zoom.open', 'Klicka för att se fotot större')} className="shrink-0">
        {img}
      </button>
      <PhotoZoom srcs={[url]} index={zoomed ? 0 : null} onIndex={() => undefined} onClose={() => setZoomed(false)} />
    </>
  );
}

export function AddSheet() {
  const { t } = useTranslation();
  const sorted = useAddStore((s) => s.sorted);
  const { close, commit, setSorted } = useAddStore.getState();
  const [openHeap, setOpenHeap] = useState<AddedKind | null>(null);
  const more = useRef<HTMLInputElement>(null);
  // A listing link brings its drawing every time: a plan that already has rooms keeps its own, and the drawing is
  // left out unless the owner says otherwise (Carl 11 dec: "gotlandsgatan har ju redan en ritning?"). Files the owner
  // picked are taken as picked.
  const fromLink = useAddStore((s) => s.fromLink);
  // This plan's rooms: an empty new floor takes the listing's drawing even when the ground floor has rooms.
  const hasRooms = useFloorMapStore((s) => s.shapes.some((sh) => sh.type === 'room' && !sh.metadata?.detached && (!s.currentPlanId || !sh.planId || sh.planId === s.currentPlanId)));
  const [drawingAnyway, setDrawingAnyway] = useState(false);
  useEffect(() => {
    if (!sorted) setDrawingAnyway(false);
  }, [sorted]);

  if (!sorted) return null;
  const unsure = sorted.filter((f) => f.kind === 'unsure');
  const move = (from: AddedKind, to: AddedKind | null) => {
    setSorted(to ? sorted.map((f) => (f.kind === from ? { ...f, kind: to } : f)) : sorted.filter((f) => f.kind !== from));
    setOpenHeap(null);
  };
  // The question holds its own pictures; unanswered, they go with the photos at Lägg in (the likelier of the two).
  const as = (k: AddedKind) => sorted.filter((f) => f.kind === k);
  const drawingHeld = !!fromLink && hasRooms && !drawingAnyway && as('drawing').length > 0 && sorted.some((f) => f.kind !== 'drawing');
  const going = drawingHeld ? sorted.filter((f) => f.kind !== 'drawing') : sorted;
  const commitGoing = () => {
    if (drawingHeld) setSorted(going);
    commit();
  };
  const label = (k: AddedKind, n: number) =>
    ({
      drawing: t('addSheet.drawings', { count: n, defaultValue_one: '{{count}} ritning', defaultValue_other: '{{count}} ritningar' }),
      photos: t('addSheet.photos', { count: n, defaultValue_one: '{{count}} foto av rum', defaultValue_other: '{{count}} foton av rum' }),
      receipt: t('addSheet.receipts', { count: n, defaultValue_one: '{{count}} kvitto eller offert', defaultValue_other: '{{count}} kvitton eller offerter' }),
      unsure: '',
    })[k];
  const becomes = (k: AddedKind) =>
    ({
      drawing: t('addSheet.drawingsBecome', 'Blir väggar och rum, en i taget'),
      photos:
        as(k).length > READ_ALL_UP_TO
          ? t('addSheet.photosBest', 'De bästa av varje rum väljs ut och blir golv, färg och möbler')
          : t('addSheet.photosBecome', 'Blir golv, färg och möbler, rum för rum'),
      receipt: t('addSheet.receiptsBecome', 'Renaida läser dem in i budgeten'),
      unsure: '',
    })[k];
  const moveTo = (k: AddedKind) =>
    ({ drawing: t('addSheet.toDrawings', 'Det är ritningar'), photos: t('addSheet.toPhotos', 'Det är foton av rum'), receipt: t('addSheet.toReceipts', 'Det är kvitton'), unsure: '' })[k];

  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent size="lg" className="max-h-[85dvh] overflow-y-auto" data-testid="add-sheet">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl font-light tracking-tight">{t('addSheet.title', 'Lägg in')}</DialogTitle>
        </DialogHeader>

        {unsure.length > 0 && (
          <div className="mt-4 flex flex-col gap-3 rounded-xl border bg-card p-4" data-testid="add-sheet-unsure">
            <div className="flex gap-2">
              {unsure.slice(0, 4).map((f, i) => (
                <Thumb key={i} file={f.file} size={64} zoomable />
              ))}
            </div>
            <span className="text-base font-medium">{t('addSheet.unsureQ', { count: unsure.length, defaultValue_one: 'En bild: ritning eller rum?', defaultValue_other: '{{count}} bilder: ritning eller rum?' })}</span>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => move('unsure', 'photos')} data-testid="add-sheet-unsure-photos">
                {t('addSheet.isRoom', 'Foton av ett rum')}
              </Button>
              <Button variant="outline" onClick={() => move('unsure', 'drawing')}>
                {t('addSheet.isDrawing', 'En ritning eller skiss')}
              </Button>
            </div>
          </div>
        )}

        <div className="mt-4 divide-y rounded-xl border bg-card">
          {HEAPS.filter((k) => as(k).length).map((k) => (
            <div key={k} data-testid={`add-sheet-heap-${k}`}>
              <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpenHeap(openHeap === k ? null : k)}>
                <span className="flex">
                  {as(k).slice(0, 2).map((f, i) => (
                    <span key={i} className={cn(i > 0 && '-ml-3')}>
                      <Thumb file={f.file} size={44} />
                    </span>
                  ))}
                </span>
                <span className={cn('flex min-w-0 flex-1 flex-col', k === 'drawing' && drawingHeld && 'opacity-60')}>
                  <span className="text-[15px] font-medium">{label(k, as(k).length)}</span>
                  <span className="text-sm text-muted-foreground">
                    {k === 'drawing' && drawingHeld ? t('addSheet.drawingHeld', 'Planen har redan sina rum, så ritningen läggs inte in igen') : becomes(k)}
                  </span>
                </span>
                {k === 'drawing' && drawingHeld ? (
                  <span
                    role="button"
                    tabIndex={0}
                    className="text-sm text-primary"
                    data-testid="add-sheet-drawing-anyway"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDrawingAnyway(true);
                    }}
                  >
                    {t('addSheet.drawingAnyway', 'Lägg in den ändå')}
                  </span>
                ) : (
                  <span className="text-sm text-muted-foreground">{openHeap === k ? '' : t('addSheet.change', 'Ändra')}</span>
                )}
              </button>
              {openHeap === k && (
                <div className="flex flex-wrap gap-2 px-4 pb-3">
                  {HEAPS.filter((o) => o !== k).map((o) => (
                    <Button key={o} variant="outline" size="sm" onClick={() => move(k, o)}>
                      {moveTo(o)}
                    </Button>
                  ))}
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={() => move(k, null)}>
                    {t('addSheet.remove', 'Ta bort ur listan')}
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-3">
          <Button variant="ghost" className="text-primary" onClick={() => more.current?.click()}>
            <Plus className="mr-1 h-4 w-4" />
            {t('addSheet.more', 'Fler filer')}
          </Button>
          <input
            ref={more}
            type="file"
            multiple
            accept="image/*,application/pdf,.heic,.heif,.zip"
            className="hidden"
            onChange={async (e) => {
              const picked = pickedFiles(e.target.files);
              e.target.value = '';
              const { sorted: added } = await sortAdded((await openAdded(picked)).files);
              setSorted([...(useAddStore.getState().sorted ?? []), ...added]);
            }}
          />
          <span className="flex-1" />
          <Button onClick={commitGoing} disabled={!going.length} data-testid="add-sheet-commit">
            {t('addSheet.commit', 'Lägg in {{count}}', { count: going.length })}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const RoomPhotosFlow = lazy(() => import('../photos/RoomPhotosFlow').then((m) => ({ default: m.RoomPhotosFlow })));

/**
 * Photos that came with a drawing (a listing link) wait until the drawing is in: a photo is read against the
 * rooms on the plan. Offered once the plan has rooms and nothing else is being asked.
 */
function LaterPhotos() {
  const { t } = useTranslation();
  const later = useAddStore((s) => s.laterPhotos);
  const laterFor = useAddStore((s) => s.laterPhotosFor);
  const needsAccount = useAddStore((s) => s.laterNeedsAccount);
  const [saving, setSaving] = useState(false);
  const here = projectOfPath(useLocation().pathname);
  // Photos that came for another home are dropped, not offered here.
  useEffect(() => {
    if (later.length && laterFor && here && laterFor !== here) useAddStore.getState().dropLaterPhotos();
  }, [later.length, laterFor, here]);
  const hasRooms = useFloorMapStore((s) => s.shapes.some((sh) => sh.type === 'room'));
  const asking = useEditorUiStore((s) => !!s.importStages || !!s.importQuestions || !!s.importPreview);
  const queued = useDrawingHandoff((s) => s.queue.length > 0 || !!s.folder);
  const sheetOpen = useAddStore((s) => !!s.sorted || !!s.photos);
  const ready = later.length > 0 && (!laterFor || laterFor === here) && hasRooms && !asking && !queued && !sheetOpen;
  // Dialogs hand over to each other in the same tick or the next: wait a beat so the offer never flashes between two.
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!ready) return setShown(false);
    const id = window.setTimeout(() => setShown(true), 900);
    return () => window.clearTimeout(id);
  }, [ready]);
  if (!shown) return null;
  return (
    <div className="fixed bottom-6 left-1/2 z-50 flex w-[min(92vw,28rem)] -translate-x-1/2 flex-col gap-3 rounded-xl border bg-background p-4 shadow-sm" role="status" data-testid="later-photos">
      <div className="flex items-center gap-3">
        <span className="flex">
          {later.slice(0, 3).map((f, i) => (
            <span key={i} className={cn(i > 0 && '-ml-3')}>
              <Thumb file={f} size={44} zoomable />
            </span>
          ))}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-[15px] font-medium">
            {needsAccount ? t('addSheet.photosAccountTitle', { count: later.length, defaultValue_one: 'Spara ritningen, så läser vi fotot', defaultValue_other: 'Spara ritningen, så läser vi dina {{count}} foton' }) : t('addSheet.laterPhotos', { count: later.length, defaultValue_one: 'Ritningen är inne. 1 foto väntar', defaultValue_other: 'Ritningen är inne. {{count}} foton väntar' })}
          </span>
          <span className="text-sm text-muted-foreground">
            {needsAccount
              ? t('addSheet.photosAccount', 'Fotona läses när du har ett konto. Det räcker med din e-post, och fotona följer med.')
              : later.length > READ_ALL_UP_TO
              ? t('addSheet.laterPhotosBest', 'De bästa av varje rum väljs ut och blir golv, färg och möbler. Du ser vilka innan de läses.')
              : t('addSheet.laterPhotosRooms', 'De blir golv, färg och möbler, rum för rum.')}
          </span>
        </span>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => useAddStore.getState().dropLaterPhotos()} data-testid="later-photos-skip">
          {t('addSheet.laterPhotosSkip', 'Hoppa över')}
        </Button>
        <Button
          onClick={() => {
            if (needsAccount) return setSaving(true);
            const files = useAddStore.getState().laterPhotos;
            useAddStore.getState().dropLaterPhotos();
            useAddStore.getState().openPhotos(files);
          }}
          data-testid="later-photos-read"
        >
          {needsAccount ? t('demo.banner.saveDrawing', 'Spara min ritning') : t('addSheet.laterPhotosRead', 'Fyll rummen')}
        </Button>
      </div>
      {/* Saved: the photos are offered on the drawing's own project, whatever its address. */}
      <SaveDrawingDialog open={saving} onOpenChange={setSaving} onSaved={() => useAddStore.setState({ laterPhotosFor: null, laterNeedsAccount: false })} />
    </div>
  );
}

/** Where the sheet and the photos it hands on live: mounted once in the planner. */
export function AddSheetHost() {
  const photos = useAddStore((s) => s.photos);
  return (
    <>
      <AddSheet />
      <LaterPhotos />
      {photos && (
        <Suspense fallback={null}>
          <RoomPhotosFlow onClose={() => useAddStore.getState().closePhotos()} presetRoom={photos.room} roomSoft={photos.roomSoft} initialFiles={photos.files} />
        </Suspense>
      )}
    </>
  );
}

export type { AddedFile };
