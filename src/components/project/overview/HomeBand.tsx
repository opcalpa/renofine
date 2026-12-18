/**
 * Översikt opens on the home (BACKLOG photos-kept-as-before-2026-12-15, steg 2; canvas "Renofine – förslag",
 * artboards OversiktBostaden + OversiktBostadenTel, Carl 15 dec: "vi kör på detta"). The drawing on the left, the
 * rooms' Före photos on the right: a room tapped shows its photos, a photo tapped shows its room. Without a drawing
 * the band is where the home begins: the listing's link, or a drawing of one's own.
 */
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Link2, Plus } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { PhotoZoom } from '@/components/floormap/photos/PhotoZoom';
import { linkIn } from '@/components/floormap/import/listingLink';
import type { PlanPreview } from '@/services/planInheritance';
import { useHomeBand } from './useHomeBand';
import { InspirationSection } from './InspirationSection';
import { useInspirationData } from './inspiration/hooks/useInspirationData';
import { useInspirationActions } from './inspiration/hooks/useInspirationActions';
import type { InspoPhoto, PhotoFilter } from './inspiration/types';

export interface OpenDrawing {
  roomId?: string;
  view?: '3d';
  /** Open Lägg in, with the listing's link when there is one. */
  add?: { link?: string };
}

interface Props {
  projectId: string;
  isMobile: boolean;
  /** May add to the drawing (owner or edit): the empty band invites; otherwise it is not there. */
  canAdd: boolean;
  onOpenDrawing: (how: OpenDrawing) => void;
  /** Only the drawing and its buttons: it stands beside what waits on the firm, and leaves the photos to their tile. */
  compact?: boolean;
  /** Something above has the page's one primary button. */
  quiet?: boolean;
  /** For the prices on material cards under "Alla bilder". */
  currency?: string;
}

/** The kinds the word in the heading chooses between, in the menu's order. */
const KINDS: PhotoFilter[] = ['before', 'during', 'after', 'inspiration', 'all'];
/** The kind a project in this phase starts on. */
const phaseKind = (status: string | null): PhotoFilter => (status === 'active' ? 'during' : status === 'completed' ? 'after' : 'before');

const MAX_TILES = 8;

function PlanSketch({ plan, selected, photoRooms, onPick, label: ariaLabel }: { label: string; plan: PlanPreview; selected: string | null; photoRooms: Set<string>; onPick: (roomId: string) => void }) {
  const box = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const r of plan.rooms) {
      for (const p of r.points) {
        xs.push(p.x);
        ys.push(p.y);
      }
    }
    for (const w of plan.walls) {
      xs.push(w.x1, w.x2);
      ys.push(w.y1, w.y2);
    }
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 1);
    const pad = span * 0.03;
    return { x: minX - pad, y: minY - pad, w: Math.max(...xs) - minX + pad * 2, h: Math.max(...ys) - minY + pad * 2, span };
  }, [plan]);
  const label = box.span * 0.028;
  return (
    <svg
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      className="h-full w-full"
      role="img"
      aria-label={ariaLabel}
      data-testid="home-band-plan"
    >
      {plan.rooms.map((r, i) => {
        const on = !!r.roomId && r.roomId === selected;
        const can = !!r.roomId;
        return (
          <polygon
            key={`r${i}`}
            points={r.points.map((p) => `${p.x},${p.y}`).join(' ')}
            className={on ? 'fill-primary/20 stroke-foreground/25' : 'fill-card stroke-foreground/25'}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            style={{ cursor: can ? 'pointer' : undefined }}
            onClick={can ? () => onPick(r.roomId!) : undefined}
            data-testid={r.name ? `home-band-room-${r.name}` : undefined}
          />
        );
      })}
      {plan.walls.map((w, i) => (
        <line key={`w${i}`} x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} className="stroke-foreground/70" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinecap="square" />
      ))}
      {plan.rooms.map((r, i) => {
        if (!r.name) return null;
        const cx = r.points.reduce((a, p) => a + p.x, 0) / r.points.length;
        const cy = r.points.reduce((a, p) => a + p.y, 0) / r.points.length;
        const hasPhotos = !!r.roomId && photoRooms.has(r.roomId);
        return (
          <text key={`t${i}`} x={cx} y={cy} fontSize={label} textAnchor="middle" dominantBaseline="middle" pointerEvents="none" className={hasPhotos ? 'fill-foreground font-medium' : 'fill-muted-foreground'}>
            {r.name}
          </text>
        );
      })}
    </svg>
  );
}

function ListingStart({ isMobile, onOpenDrawing, quiet }: { isMobile: boolean; onOpenDrawing: Props['onOpenDrawing']; quiet: boolean }) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const [bad, setBad] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const link = linkIn(value);
    if (!link) return setBad(true);
    onOpenDrawing({ add: { link } });
  };
  return (
    <section aria-label={t('overview.home.label', 'Bostaden')} className="grid overflow-hidden rounded-xl border bg-card md:grid-cols-[1.15fr_1fr]" data-testid="home-band-empty">
      <div className="m-4 hidden items-center justify-center rounded-lg border border-dashed bg-muted/40 md:flex md:m-5">
        <svg viewBox="0 0 220 140" className="w-64 text-muted-foreground/50" aria-hidden="true">
          <path d="M10 10h200v120H10zM110 10v70M10 80h140M150 80v50" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </div>
      <div className="flex flex-col justify-center gap-3 p-5 md:p-7">
        <h2 className="font-display text-xl font-normal tracking-tight md:text-2xl">{t('overview.home.startTitle', 'Börja med bostaden')}</h2>
        <p className="text-sm text-muted-foreground">
          {isMobile
            ? t('overview.home.startPhone', 'Ritningen läggs in på datorn: klistra in länken till annonsen eller släpp planritningen. Rummens foton sparas som före-bilder på sina rum.')
            : t('overview.home.startBody', 'Klistra in länken till annonsen. Ritningen och rummens foton hämtas, och fotona sparas som före-bilder på sina rum. Foton av fasaden och gården sparas inte.')}
        </p>
        {!isMobile && (
          <>
            <form className="flex gap-2" onSubmit={submit}>
              <label htmlFor="home-band-link" className="sr-only">{t('overview.home.linkLabel', 'Länken till annonsen')}</label>
              <div className="relative min-w-0 flex-1">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="home-band-link" type="url" inputMode="url" value={value} onChange={(e) => {
                  setValue(e.target.value);
                  setBad(false);
                }} placeholder={t('overview.home.linkLabel', 'Länken till annonsen')} className="pl-9" data-testid="home-band-link" />
              </div>
              <Button type="submit" variant={quiet ? 'outline' : 'default'} data-testid="home-band-fetch">{t('overview.home.fetch', 'Hämta')}</Button>
            </form>
            {bad && <p className="text-sm text-destructive">{t('addSheet.linkBadUrl', 'Det där ser inte ut som en länk. Klistra in hela adressen till annonsen.')}</p>}
            {/* Two ways, two links: "rita själv" opened the upload (nattvandraren 18 dec, five of five beginners). */}
            <p className="text-sm text-muted-foreground">
              {t('overview.home.or', 'eller')}{' '}
              <button type="button" className="text-primary hover:underline" onClick={() => onOpenDrawing({ add: {} })} data-testid="home-band-draw">
                {t('overview.home.orUploadPlan', 'lägg in en planritning')}
              </button>{' '}
              {t('overview.home.or', 'eller')}{' '}
              <button type="button" className="text-primary hover:underline" onClick={() => onOpenDrawing({})} data-testid="home-band-draw-self">
                {t('overview.home.drawYourself', 'rita själv')}
              </button>
            </p>
          </>
        )}
      </div>
    </section>
  );
}

export function HomeBand({ projectId, isMobile, canAdd, onOpenDrawing, compact = false, quiet = false, currency = 'SEK' }: Props) {
  const { t } = useTranslation();
  const { data, isLoading, isError } = useHomeBand(projectId, true);
  const pictures = useInspirationData(projectId, 'all');
  const [room, setRoom] = useState<string | null>(null);
  const [chosenKind, setKind] = useState<PhotoFilter | null>(null);
  const [allOpen, setAllOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [kindMenu, setKindMenu] = useState(false);
  const [addMenu, setAddMenu] = useState(false);
  const [link, setLink] = useState('');
  const [zoom, setZoom] = useState<{ list: InspoPhoto[]; index: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const { handleUpload, importLink, uploading } = useInspirationActions(projectId, 'gallery', 'before', 'all', [], () => {});

  const plan = data?.plan ?? null;
  const names = useMemo(() => new Map((plan?.rooms ?? []).filter((r) => r.roomId && r.name).map((r) => [r.roomId!, r.name!])), [plan]);
  const byKind = useMemo<Record<PhotoFilter, InspoPhoto[]>>(() => {
    const { beforePhotos, duringPhotos, afterPhotos, allPhotos } = pictures;
    return { before: beforePhotos, during: duringPhotos, after: afterPhotos, inspiration: allPhotos, all: [...beforePhotos, ...duringPhotos, ...afterPhotos, ...allPhotos] };
  }, [pictures]);
  // The phase's kind, or the first kind that has pictures, so the band is not empty for nothing.
  const startKind = useMemo<PhotoFilter>(() => {
    const own = phaseKind(data?.status ?? null);
    return [own, 'before', 'inspiration', 'during', 'after'].find((k) => byKind[k as PhotoFilter].length) as PhotoFilter | undefined ?? own;
  }, [data?.status, byKind]);
  const kind = chosenKind ?? startKind;
  const ofKind = byKind[kind];
  const photoRooms = useMemo(() => new Set(ofKind.map((p) => p.roomId).filter((id): id is string => !!id)), [ofKind]);

  // A drawing that could not be read is not shown, and never taken for "no drawing".
  if (isError) return null;
  if (isLoading) return <Skeleton className="h-[372px] w-full rounded-xl md:h-[372px]" />;
  if (!plan || (plan.rooms.length === 0 && plan.walls.length === 0)) return canAdd ? <ListingStart isMobile={isMobile} onOpenDrawing={onOpenDrawing} quiet={quiet} /> : null;

  const kindLabel = (k: PhotoFilter) =>
    ({
      before: t('overview.home.kind.before', 'Före'),
      during: t('overview.home.kind.during', 'Pågående'),
      after: t('overview.home.kind.after', 'Efter'),
      inspiration: t('overview.home.kind.inspiration', 'Inspiration'),
      all: t('overview.home.kind.all', 'Alla bilder'),
    })[k];
  const roomName = (id: string | null) => (id ? names.get(id) ?? ofKind.find((p) => p.roomId === id)?.roomName ?? t('overview.home.thisRoom', 'Rummet') : null);
  const ofRoom = room ? ofKind.filter((p) => p.roomId === room) : [];
  // All rooms: one picture per room (tap = that room's), then the ones that belong to no room.
  const firstPerRoom = [...photoRooms].map((id) => ofKind.find((p) => p.roomId === id)!).filter(Boolean);
  const loose = ofKind.filter((p) => !p.roomId);
  const shown = room ? ofRoom : [...firstPerRoom, ...loose];
  const fromListing = kind === 'before' || kind === 'all' ? ofKind.find((p) => p.source === 'listing' && p.sourceUrl)?.sourceUrl ?? null : null;
  const host = fromListing ? new URL(fromListing).hostname.replace(/^www\./, '') : null;

  const sub = room
    ? ofRoom.length
      ? t('overview.home.roomCount', { count: ofRoom.length, defaultValue_one: '1 foto', defaultValue_other: '{{count}} foton' })
      : t('overview.home.roomNoneKind', 'Inga bilder av rummet här än')
    : ofKind.length
      ? photoRooms.size
        ? t('overview.home.allCount', { count: ofKind.length, rooms: photoRooms.size, defaultValue_one: '1 foto. Tryck på ett rum för dess foton.', defaultValue_other: '{{count}} foton av {{rooms}} rum. Tryck på ett rum för dess foton.' })
        : t('overview.home.looseCount', { count: ofKind.length, defaultValue_one: '1 bild för hela projektet', defaultValue_other: '{{count}} bilder för hela projektet' })
      : kind === 'before'
        ? t('overview.home.none', 'Fotona av rummen hamnar här när du går igenom dem i ritningen.')
        : kind === 'during'
          ? t('overview.home.noneDuring', 'Inga bilder från bygget än.')
          : kind === 'after'
            ? t('overview.home.noneAfter', 'Efter-bilderna tas när bygget är klart.')
            : t('overview.home.noneAny', 'Inga bilder här än.');

  const open = (p: InspoPhoto, i: number) => (room || !p.roomId ? setZoom({ list: room ? shown : loose, index: room ? i : loose.indexOf(p) }) : setRoom(p.roomId));
  const tiles = shown.slice(0, MAX_TILES);
  const more = shown.length - tiles.length;
  const target = { kind: kind === 'all' ? 'inspiration' : kind, roomId: room };
  const addTo = room
    ? t('overview.home.addTo', 'Sparas som {{kind}} i {{room}}', { kind: kindLabel(target.kind as PhotoFilter).toLowerCase(), room: roomName(room) })
    : t('overview.home.addToProject', 'Sparas som {{kind}} för hela projektet', { kind: kindLabel(target.kind as PhotoFilter).toLowerCase() });
  const submitLink = async (e: FormEvent) => {
    e.preventDefault();
    if (await importLink(link, target)) {
      setLink('');
      setLinkOpen(false);
    }
  };

  if (compact) {
    return (
      <section aria-label={t('overview.home.label', 'Bostaden')} className="flex h-full min-h-[280px] flex-col gap-3 rounded-xl border bg-card p-4" data-testid="home-band">
        <div className="min-h-0 flex-1 rounded-lg bg-muted/60 p-2">
          <PlanSketch label={t('overview.home.drawing', 'Ritningen')} plan={plan} selected={null} photoRooms={photoRooms} onPick={(id) => onOpenDrawing({ roomId: id })} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => onOpenDrawing({})} data-testid="home-band-open">
            {t('overview.home.open', 'Öppna ritningen')}
          </Button>
          <Button variant="outline" onClick={() => onOpenDrawing({ view: '3d' })} data-testid="home-band-3d">
            {t('overview.home.open3d', 'Titta i 3D')}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-3">
    <section aria-label={t('overview.home.label', 'Bostaden')} className="grid overflow-hidden rounded-xl border bg-card md:h-[372px] md:grid-cols-[1.15fr_1fr]" data-testid="home-band">
      <div className="flex min-h-0 flex-col gap-3 p-3 md:border-r md:p-5">
        <div className="hidden items-baseline gap-2 md:flex">
          <span className="text-[15px] font-semibold">{t('overview.home.drawing', 'Ritningen')}</span>
          <span className="text-sm text-muted-foreground">{t('overview.home.rooms', { count: names.size, defaultValue_one: '1 rum', defaultValue_other: '{{count}} rum' })}</span>
        </div>
        <div className="h-44 min-h-0 rounded-lg bg-muted/60 p-2 md:h-auto md:flex-1">
          <PlanSketch label={t('overview.home.planLabel', 'Ritningen. Tryck på ett rum för dess foton.')} plan={plan} selected={room} photoRooms={photoRooms} onPick={(id) => setRoom((cur) => (cur === id ? null : id))} />
        </div>
        {!isMobile && (
          <div className="flex gap-2">
            <Button variant={quiet ? 'outline' : 'default'} onClick={() => onOpenDrawing({ roomId: room ?? undefined })} data-testid="home-band-open">
              {t('overview.home.open', 'Öppna ritningen')}
            </Button>
            <Button variant="outline" onClick={() => onOpenDrawing({ roomId: room ?? undefined, view: '3d' })} data-testid="home-band-3d">
              {t('overview.home.open3d', 'Titta i 3D')}
            </Button>
          </div>
        )}
      </div>
      <div className="flex min-h-0 min-w-0 flex-col gap-2 p-3 pt-0 md:p-5">
        <div className="flex items-center gap-1">
          <Popover open={kindMenu} onOpenChange={setKindMenu}>
            <PopoverTrigger asChild>
              <button type="button" className="inline-flex items-center gap-1 border-b border-dotted border-muted-foreground/60 text-[15px] font-semibold hover:border-primary" data-testid="home-band-kind" aria-label={t('overview.home.kindPick', 'Välj vilka bilder som visas')}>
                {kindLabel(kind)}
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-56 p-1">
              {KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  role="menuitemradio"
                  aria-checked={k === kind}
                  className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-sm hover:bg-accent ${k === kind ? 'font-semibold' : ''}`}
                  onClick={() => {
                    setKind(k);
                    setKindMenu(false);
                  }}
                  data-testid={`home-band-kind-${k}`}
                >
                  <span>{kindLabel(k)}</span>
                  <span className="text-muted-foreground">{byKind[k].length || '–'}</span>
                </button>
              ))}
            </PopoverContent>
          </Popover>
          <span className="text-[15px] font-semibold" data-testid="home-band-heading">· {room ? roomName(room) : t('overview.home.allRoomsLower', 'alla rum')}</span>
          {room && (
            <button type="button" className="ml-1 text-sm text-primary hover:underline" onClick={() => setRoom(null)}>
              {t('overview.home.allRooms', 'Alla rum')}
            </button>
          )}
          {canAdd && (
            <Popover open={addMenu} onOpenChange={setAddMenu}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="icon" className="ml-auto h-8 w-8" aria-label={t('overview.home.add', 'Lägg in bilder')} disabled={uploading} data-testid="home-band-add">
                  <Plus className="h-4 w-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 p-1">
                <p className="px-2 pb-1 pt-1.5 text-xs text-muted-foreground">{addTo}</p>
                {isMobile && (
                  <button type="button" className="flex w-full rounded px-2 py-2 text-sm hover:bg-accent" onClick={() => { setAddMenu(false); cameraRef.current?.click(); }}>
                    {t('overview.home.takePhoto', 'Ta ett foto')}
                  </button>
                )}
                <button type="button" className="flex w-full rounded px-2 py-2 text-sm hover:bg-accent" onClick={() => { setAddMenu(false); fileRef.current?.click(); }} data-testid="home-band-add-files">
                  {t('overview.home.chooseFiles', 'Välj bilder')}
                </button>
                <button type="button" className="flex w-full rounded px-2 py-2 text-sm hover:bg-accent" onClick={() => { setAddMenu(false); setLinkOpen(true); }} data-testid="home-band-add-link">
                  {t('overview.home.fromLink', 'Från en länk (även Pinterest)')}
                </button>
              </PopoverContent>
            </Popover>
          )}
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" data-testid="home-band-file" onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; if (files.length) void handleUpload(files, target); }} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; if (files.length) void handleUpload(files, target); }} />
        </div>
        {linkOpen && (
          <form className="flex gap-2" onSubmit={submitLink}>
            <label htmlFor="home-band-add-url" className="sr-only">{t('overview.home.linkToPicture', 'Länk till bilden')}</label>
            <Input id="home-band-add-url" autoFocus value={link} onChange={(e) => setLink(e.target.value)} placeholder={t('overview.home.linkToPicture', 'Länk till bilden eller Pinterest-pinnen')} className="h-9" />
            <Button type="submit" size="sm" className="h-9" disabled={!link.trim() || uploading}>{t('overview.home.fetch', 'Hämta')}</Button>
          </form>
        )}
        <span className="text-sm text-muted-foreground">{sub}</span>
        {tiles.length > 0 && (
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0" data-testid="home-band-photos">
            {tiles.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => open(p, i)}
                aria-label={room || !p.roomId ? t('overview.home.zoom', 'Visa fotot större') : t('overview.home.showRoom', 'Visa fotona av {{room}}', { room: roomName(p.roomId) ?? '' })}
                className="relative h-20 w-28 shrink-0 overflow-hidden rounded-md bg-muted md:aspect-[4/3] md:h-auto md:w-auto"
              >
                <img src={p.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                {!room && p.roomId && (
                  <span className="absolute bottom-1 left-1 rounded bg-card/90 px-1.5 py-0.5 text-[11px]">{roomName(p.roomId)}</span>
                )}
                {more > 0 && i === tiles.length - 1 && (
                  <span className="absolute inset-0 flex items-center justify-center bg-foreground/50 text-sm font-medium text-background">+{more}</span>
                )}
              </button>
            ))}
          </div>
        )}
        <div className="mt-auto flex items-baseline gap-3 pt-1">
          {host && fromListing && (
            <a href={fromListing} target="_blank" rel="noreferrer" className="hidden min-w-0 flex-1 truncate text-xs text-muted-foreground hover:underline md:block">
              {t('overview.home.fromListing', 'Från annonsen hos {{host}}', { host })}
            </a>
          )}
          <button type="button" className="ml-auto shrink-0 text-sm font-medium text-primary hover:underline" onClick={() => setAllOpen((o) => !o)} aria-expanded={allOpen} data-testid="home-band-all">
            {allOpen ? t('overview.home.allClose', 'Fäll ihop') : t('overview.home.allOpen', 'Alla bilder ›')}
          </button>
        </div>
        {isMobile && (
          <Button variant={quiet ? 'outline' : 'default'} className="mt-2 h-12" onClick={() => onOpenDrawing({ roomId: room ?? undefined })} data-testid="home-band-open">
            {t('overview.home.look', 'Titta på ritningen')}
          </Button>
        )}
      </div>
      <PhotoZoom
        srcs={zoom?.list.map((p) => p.url) ?? []}
        index={zoom?.index ?? null}
        captions={zoom?.list.map((p) => (p.roomId ? roomName(p.roomId) ?? undefined : p.caption ?? undefined))}
        onIndex={(index) => setZoom((z) => (z ? { ...z, index } : z))}
        onClose={() => setZoom(null)}
      />
    </section>
    {allOpen && <InspirationSection projectId={projectId} currency={currency} filter={kind} room={room} embedded />}
    </div>
  );
}
