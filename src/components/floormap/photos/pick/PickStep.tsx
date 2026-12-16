/**
 * "Vi valde 14 av 200 bilder": what was chosen out of a folder, room by room, before any of it is read. The answer
 * is one tap; a room's other photos are one tap away, and a photo is taken in or out where it stands.
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { PickResult } from './pickPhotos';

/** Measured 11 dec: 34 photos in 106 s, four at a time. */
const SECONDS_PER_PHOTO = 3;

export function PickingStep({ done, of }: { done: number; of: number }) {
  const { t } = useTranslation();
  const looking = done < of;
  return (
    <div className="flex flex-col gap-3" data-testid="photo-picking">
      <p className="flex items-center gap-2 text-sm font-medium">
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
        {looking ? t('photos.pick.looking', 'Tittar igenom bilderna, {{done}} av {{count}}', { done, count: of }) : t('photos.pick.sorting', 'Sorterar dem rum för rum')}
      </p>
      <div className="h-1 overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full bg-primary transition-[width]', !looking && 'animate-pulse')} style={{ width: `${of ? (done / of) * 100 : 0}%` }} />
      </div>
    </div>
  );
}

interface Props {
  result: PickResult;
  roomNames: string[];
  chosen: Set<number>;
  onChosen: (next: Set<number>) => void;
  onZoom: (indexes: number[], at: number) => void;
  onRead: () => void;
}

export function PickStep({ result, roomNames, chosen, onChosen, onZoom, onRead }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const { photos, byRoom } = result;
  const groups = useMemo(() => {
    const of = (name: string) => photos.flatMap((p, i) => (p.room === name ? [i] : []));
    return roomNames.map((name) => ({ name, all: of(name) })).filter((g) => g.all.length);
  }, [photos, roomNames]);
  const others = useMemo(() => photos.flatMap((p, i) => (!p.room && p.small ? [i] : [])), [photos]);
  const empty = byRoom ? roomNames.filter((n) => !groups.some((g) => g.name === n)) : [];
  const unopenable = photos.filter((p) => p.why === 'unopenable').length;

  const toggle = (i: number) => {
    const next = new Set(chosen);
    if (!next.delete(i)) next.add(i);
    onChosen(next);
  };
  const flip = (key: string) =>
    setOpen((o) => {
      const next = new Set(o);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const tile = (i: number, list: number[], at: number) => {
    const on = chosen.has(i);
    return (
      <span key={i} className="relative">
        <button type="button" onClick={() => onZoom(list, at)} title={t('photos.zoom.open', 'Klicka för att se fotot större')} className="block w-full">
          <img src={photos[i].small!} alt="" className={cn('aspect-square w-full cursor-zoom-in rounded-md object-cover', !on && 'opacity-45')} />
        </button>
        {/* The whole corner answers a thumb; the mark itself is small. */}
        <button
          type="button"
          onClick={() => toggle(i)}
          aria-pressed={on}
          aria-label={on ? t('photos.pick.takeOut', 'Läs inte den här bilden') : t('photos.pick.takeIn', 'Läs den här bilden också')}
          className="absolute right-0 top-0 flex h-9 w-9 items-start justify-end p-1.5"
          data-testid="photo-pick-toggle"
        >
          <span className={cn('flex h-5 w-5 items-center justify-center rounded-full border', on ? 'border-primary bg-primary text-primary-foreground' : 'border-foreground/30 bg-background/90')}>
            {on ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
          </span>
        </button>
      </span>
    );
  };

  const section = (key: string, title: string, all: number[], hint?: string) => {
    const taken = all.filter((i) => chosen.has(i));
    const isOpen = open.has(key);
    const shown = isOpen ? all : taken;
    const more = all.length - taken.length;
    return (
      <section key={key} className="flex flex-col gap-2" data-testid="photo-pick-room" data-room={key}>
        <div className="flex items-baseline gap-2">
          <h3 className="min-w-0 truncate text-sm font-medium">{title}</h3>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{t('photos.pick.ofRoom', '{{n}} av {{count}}', { n: taken.length, count: all.length })}</span>
          {(more > 0 || isOpen) && (
            <button type="button" onClick={() => flip(key)} className="-my-2 ml-auto shrink-0 py-2 text-sm text-primary" aria-expanded={isOpen}>
              {isOpen ? t('photos.pick.fewer', 'Visa valda') : t('photos.pick.all', 'Visa alla')}
            </button>
          )}
        </div>
        {hint && !isOpen && !taken.length && <p className="-mt-1 text-xs text-muted-foreground">{hint}</p>}
        {shown.length > 0 && <div className="grid grid-cols-4 gap-1.5">{shown.map((i, at) => tile(i, shown, at))}</div>}
      </section>
    );
  };

  // Nothing was left out: say so, never "the sharpest".
  const everything = !byRoom && result.chosen.length === photos.length;
  const seconds = Math.max(5, Math.round((chosen.size * SECONDS_PER_PHOTO) / 5) * 5);
  return (
    <div className="flex min-h-full flex-col" data-testid="photo-pick">
      <h2 className="text-xl font-medium">{everything ? t('photos.pick.titleAll', '{{count}} bilder', { count: photos.length }) : t('photos.pick.title', 'Vi valde {{n}} av {{count}} bilder', { n: result.chosen.length, count: photos.length })}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {byRoom
          ? t('photos.pick.why', 'De som visar mest av varje rum. Resten läses inte och sparas inte.')
          : everything
            ? t('photos.pick.whyAll', 'Bilderna gick inte att sortera rum för rum just nu. Ta bort dem som inte visar ett rum, så går det fortare.')
            : t('photos.pick.whyNoRooms', 'Bilderna gick inte att sortera rum för rum just nu, så det blev de skarpaste.')}
      </p>
      <div className="mt-5 flex flex-col gap-5">
        {groups.map((g) => section(g.name, g.name, g.all))}
        {others.length > 0 &&
          section('\u0000', byRoom ? t('photos.pick.others', 'Övriga') : t('photos.pick.pictures', 'Bilder'), others, byRoom ? t('photos.pick.othersHint', 'Fasad, trapphus, närbilder och samma vy två gånger') : undefined)}
        {empty.length > 0 && (
          <p className="text-xs text-muted-foreground" data-testid="photo-pick-empty">
            {t('photos.pick.noPhotosOf', 'Inga bilder av {{rooms}}', { rooms: empty.join(', ') })}
          </p>
        )}
        {unopenable > 0 && (
          <p className="text-xs text-muted-foreground">
            {t('photos.pick.unopenable', { count: unopenable, defaultValue_one: '1 bild gick inte att öppna', defaultValue_other: '{{count}} bilder gick inte att öppna' })}
          </p>
        )}
      </div>
      <div className="sticky -bottom-4 -mx-4 -mb-4 mt-auto bg-background px-4 pb-5 pt-4">
        <Button className="h-12 w-full" disabled={!chosen.size} onClick={onRead} data-testid="photo-pick-read">
          {t('photos.pick.read', { count: chosen.size, seconds, defaultValue_one: 'Läs 1 bild (≈{{seconds}} s)', defaultValue_other: 'Läs {{count}} bilder (≈{{seconds}} s)' })}
        </Button>
      </div>
    </div>
  );
}
