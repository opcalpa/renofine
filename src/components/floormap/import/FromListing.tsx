/**
 * Ur annonsen (beslut 11 dec § 2 steg a, canvas "Ur annonsen", Carl: "bra vi kör på det"): when a drawing from a
 * listing link is in, the listing's ceiling height, living area and room count are said beside what the drawing
 * gave. The sure in one go (Ta med, Hoppa över, Ändra); a room count that is short is one question after. Nothing
 * is set before Ta med, and Ta med is one undo step. The photos that wait (LaterPhotos) come after this.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAddStore } from './addStore';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from '../editor/state/uiStore';
import { useDrawingHandoff } from '../editor/state/drawingHandoff';
import { execute } from '../editor/core/commands';
import { latestStep, undo } from '../editor/core/executor';
import { listingCheck, roomsShort } from './listingFacts';

const metres = (mm: number) => (mm / 1000).toLocaleString('sv-SE', { maximumFractionDigits: 2 });
const m2 = (v: number) => v.toLocaleString('sv-SE', { maximumFractionDigits: 1 });

/** The import is done and nothing else is open: the same wait as the photos that come after. */
export function useImportSettled(): boolean {
  const hasRooms = useFloorMapStore((s) => s.shapes.some((sh) => sh.type === 'room'));
  const asking = useEditorUiStore((s) => !!s.importStages || !!s.importQuestions || !!s.importPreview);
  const queued = useDrawingHandoff((s) => s.queue.length > 0 || !!s.folder);
  const sheetOpen = useAddStore((s) => !!s.sorted || !!s.photos);
  const ready = hasRooms && !asking && !queued && !sheetOpen;
  // Dialogs hand over to each other in the same tick or the next: wait a beat so an offer never flashes between two.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!ready) return setSettled(false);
    const id = window.setTimeout(() => setSettled(true), 900);
    return () => window.clearTimeout(id);
  }, [ready]);
  return settled;
}

export function FromListing() {
  const { t } = useTranslation();
  const facts = useAddStore((s) => s.listing);
  const settled = useImportSettled();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const [phase, setPhase] = useState<'bulk' | 'ask'>('bulk');
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState('');
  const check = useMemo(() => (facts && settled ? listingCheck(shapes, facts, planId) : null), [facts, settled, shapes, planId]);

  const short = !!check && roomsShort(check.rooms);
  const hasBulk = !!check && (!!check.ceiling || !!check.area || (!!check.rooms && !short));
  useEffect(() => {
    // Nothing the listing says that the drawing does not already: the panel never shows, the photos go on.
    if (check && !hasBulk && !short) useAddStore.getState().dropListing();
  }, [check, hasBulk, short]);
  useEffect(() => {
    if (!facts) {
      setPhase('bulk');
      setEditing(false);
      setTyped('');
    }
  }, [facts]);
  if (!check || !facts) return null;
  // Only the room count to say, and it is short: straight to the question.
  const asking = phase === 'ask' || (!hasBulk && short);

  const ceilingMm = check.ceiling ? Number(typed) || check.ceiling.mm : null;
  const done = () => useAddStore.getState().dropListing();
  const after = () => (short ? setPhase('ask') : done());

  const take = () => {
    if (check.ceiling && ceilingMm && ceilingMm >= 1800 && ceilingMm <= 6000) {
      execute('wall.setHeight', { ids: check.ceiling.wallIds, heightMM: ceilingMm });
      const step = latestStep();
      toast(t('addSheet.fromListingCeilingSet', 'Takhöjd {{height}} m i {{count}} rum', { height: metres(ceilingMm), count: check.ceiling.rooms }), {
        action: { label: t('common.undo', 'Ångra'), onClick: () => latestStep() === step && undo() },
      });
    }
    after();
  };

  const countRoom = (id: string, name: string) => {
    const room = useFloorMapStore.getState().shapes.find((s) => s.id === id);
    if (room) execute('shape.update', { id, updates: { metadata: { ...room.metadata, roomType: 'bedroom' } } });
    toast(t('addSheet.fromListingCounted', '{{name}} räknas som rum', { name }));
    done();
  };

  const card = 'fixed bottom-6 left-1/2 z-50 flex w-[min(92vw,28rem)] -translate-x-1/2 flex-col gap-3 rounded-xl border bg-background p-4 shadow-sm';

  if (asking && check.rooms) {
    const { stated, found, candidates } = check.rooms;
    return (
      <div className={card} role="status" data-testid="from-listing">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('addSheet.fromListingTitle', 'Ur annonsen')}</span>
        <span className="text-[15px] font-medium" data-testid="from-listing-ask">
          {found.length
            ? t('addSheet.fromListingShort', 'Annonsen säger {{stated}} rum. Jag hittade {{count}}: {{names}}. Vilket är det som saknas?', { stated, count: found.length, names: found.join(' och ') })
            : t('addSheet.fromListingShortNone', 'Annonsen säger {{stated}} rum. Jag hittade inget sovrum eller vardagsrum. Vilket är ett rum?', { stated })}
        </span>
        <div className="flex flex-wrap gap-2">
          {candidates.slice(0, 3).map((c) => (
            <Button key={c.id} variant="secondary" size="sm" onClick={() => countRoom(c.id, c.name)} data-testid="from-listing-count-room">
              {t('addSheet.fromListingIsRoom', '{{name}} är ett rum', { name: c.name })}
            </Button>
          ))}
          <Button variant="secondary" size="sm" onClick={() => { toast(t('addSheet.fromListingMissingHint', 'Rita rummet, eller lägg in en ritning där det finns med.')); done(); }}>
            {t('addSheet.fromListingMissing', 'Det saknas på ritningen')}
          </Button>
          <Button variant="ghost" size="sm" onClick={done} data-testid="from-listing-wrong">
            {t('addSheet.fromListingWrong', 'Annonsen räknar fel')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={card} role="status" data-testid="from-listing">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('addSheet.fromListingTitle', 'Ur annonsen')}</span>
        <span className="text-sm text-muted-foreground">{t('addSheet.fromListingHint', 'Annonsen säger vad, inte var. Inget sätts förrän du trycker Ta med.')}</span>
      </div>
      {check.ceiling && ceilingMm && (
        <div className="flex flex-col gap-1" data-testid="from-listing-ceiling">
          <span className="text-[15px] font-medium">{t('addSheet.fromListingCeiling', 'Takhöjd {{height}} m i alla {{count}} rum', { height: metres(ceilingMm), count: check.ceiling.rooms })}</span>
          {editing && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              {t('addSheet.fromListingCeilingMm', 'Takhöjd i mm')}
              <Input
                autoFocus
                inputMode="numeric"
                className="h-8 w-24"
                value={typed || String(check.ceiling.mm)}
                onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && take()}
                data-testid="from-listing-ceiling-input"
              />
            </label>
          )}
        </div>
      )}
      {check.area && (
        <div className="flex flex-col gap-1">
          <span className="text-[15px] font-medium">{t('addSheet.fromListingArea', 'Boarea {{area}} m²', { area: m2(check.area.statedM2) })}</span>
          <span className="text-sm text-muted-foreground">{t('addSheet.fromListingAreaFloor', 'Rummens golv blir {{floor}} m², väggarna tar resten.', { floor: m2(check.area.floorM2) })}</span>
        </div>
      )}
      {check.rooms && !short && (
        <div className="flex flex-col gap-1" data-testid="from-listing-rooms">
          <span className="text-[15px] font-medium">{t('addSheet.fromListingRoomsMatch', '{{count}} rum, som annonsen säger', { count: check.rooms.stated })}</span>
          <span className="text-sm text-muted-foreground">{t('addSheet.fromListingRoomsFound', 'Jag hittade {{names}}.', { names: check.rooms.found.join(' och ') })}</span>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={take} data-testid="from-listing-take">{t('addSheet.fromListingTake', 'Ta med')}</Button>
        <Button variant="secondary" onClick={after} data-testid="from-listing-skip">{t('addSheet.fromListingSkip', 'Hoppa över')}</Button>
        {check.ceiling && !editing && (
          <Button variant="ghost" onClick={() => setEditing(true)} data-testid="from-listing-edit">{t('addSheet.fromListingEdit', 'Ändra')}</Button>
        )}
      </div>
    </div>
  );
}
