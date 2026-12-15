/**
 * Översikt opens on the home (BACKLOG photos-kept-as-before-2026-12-15, steg 2; canvas "Renofine – förslag",
 * artboards OversiktBostaden + OversiktBostadenTel, Carl 15 dec: "vi kör på detta"). The drawing on the left, the
 * rooms' Före photos on the right: a room tapped shows its photos, a photo tapped shows its room. Without a drawing
 * the band is where the home begins: the listing's link, or a drawing of one's own.
 */
import { useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { PhotoZoom } from '@/components/floormap/photos/PhotoZoom';
import { linkIn } from '@/components/floormap/import/listingLink';
import type { PlanPreview } from '@/services/planInheritance';
import { useHomeBand, type BeforePhoto } from './useHomeBand';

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
}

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

function ListingStart({ isMobile, onOpenDrawing }: { isMobile: boolean; onOpenDrawing: Props['onOpenDrawing'] }) {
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
              <Button type="submit" data-testid="home-band-fetch">{t('overview.home.fetch', 'Hämta')}</Button>
            </form>
            {bad && <p className="text-sm text-destructive">{t('addSheet.linkBadUrl', 'Det där ser inte ut som en länk. Klistra in hela adressen till annonsen.')}</p>}
            <button type="button" className="self-start text-sm text-primary hover:underline" onClick={() => onOpenDrawing({ add: {} })} data-testid="home-band-draw">
              {t('overview.home.orDraw', 'eller lägg in en planritning eller rita själv')}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

export function HomeBand({ projectId, isMobile, canAdd, onOpenDrawing, compact = false, quiet = false }: Props) {
  const { t } = useTranslation();
  const { data, isLoading, isError } = useHomeBand(projectId, true);
  const [room, setRoom] = useState<string | null>(null);
  const [zoom, setZoom] = useState<{ list: BeforePhoto[]; index: number } | null>(null);

  const plan = data?.plan ?? null;
  const photos = useMemo(() => data?.photos ?? [], [data]);
  const names = useMemo(() => new Map((plan?.rooms ?? []).filter((r) => r.roomId && r.name).map((r) => [r.roomId!, r.name!])), [plan]);
  const photoRooms = useMemo(() => new Set(photos.map((p) => p.roomId)), [photos]);

  // A drawing that could not be read is not shown, and never taken for "no drawing".
  if (isError) return null;
  if (isLoading) return <Skeleton className="h-[372px] w-full rounded-xl md:h-[372px]" />;
  if (!plan || (plan.rooms.length === 0 && plan.walls.length === 0)) return canAdd ? <ListingStart isMobile={isMobile} onOpenDrawing={onOpenDrawing} /> : null;

  const roomName = room ? names.get(room) ?? t('overview.home.thisRoom', 'Rummet') : null;
  const ofRoom = room ? photos.filter((p) => p.roomId === room) : [];
  // All rooms: one photo per room, in the plan's order; tapping one shows that room's.
  const firstPerRoom = [...photoRooms].map((id) => photos.find((p) => p.roomId === id)!).filter(Boolean);
  const shown = room ? ofRoom : firstPerRoom;
  const source = photos.find((p) => p.sourceUrl)?.sourceUrl ?? null;
  const host = source ? new URL(source).hostname.replace(/^www\./, '') : null;

  const heading = room ? t('overview.home.beforeRoom', 'Före · {{room}}', { room: roomName }) : t('overview.home.beforeAll', 'Före · alla rum');
  const sub = room
    ? ofRoom.length
      ? t('overview.home.roomCount', { count: ofRoom.length, defaultValue_one: '1 foto', defaultValue_other: '{{count}} foton' })
      : t('overview.home.roomNone', 'Inga före-bilder av rummet än')
    : photos.length
      ? t('overview.home.allCount', { count: photos.length, rooms: photoRooms.size, defaultValue_one: '1 foto. Tryck på ett rum för dess foton.', defaultValue_other: '{{count}} foton av {{rooms}} rum. Tryck på ett rum för dess foton.' })
      : t('overview.home.none', 'Fotona av rummen hamnar här när du går igenom dem i ritningen.');

  const open = (p: BeforePhoto, i: number) => (room ? setZoom({ list: shown, index: i }) : setRoom(p.roomId));
  const tiles = shown.slice(0, MAX_TILES);
  const more = shown.length - tiles.length;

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
        <div className="flex items-baseline gap-2">
          <span className="text-[15px] font-semibold" data-testid="home-band-heading">{heading}</span>
          {room && (
            <button type="button" className="text-sm text-primary hover:underline" onClick={() => setRoom(null)}>
              {t('overview.home.allRooms', 'Alla rum')}
            </button>
          )}
        </div>
        <span className="text-sm text-muted-foreground">{sub}</span>
        {tiles.length > 0 && (
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0" data-testid="home-band-photos">
            {tiles.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => open(p, i)}
                aria-label={room ? t('overview.home.zoom', 'Visa fotot större') : t('overview.home.showRoom', 'Visa fotona av {{room}}', { room: names.get(p.roomId) ?? '' })}
                className="relative h-20 w-28 shrink-0 overflow-hidden rounded-md bg-muted md:aspect-[4/3] md:h-auto md:w-auto"
              >
                <img src={p.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                {!room && names.get(p.roomId) && (
                  <span className="absolute bottom-1 left-1 rounded bg-card/90 px-1.5 py-0.5 text-[11px]">{names.get(p.roomId)}</span>
                )}
                {more > 0 && i === tiles.length - 1 && (
                  <span className="absolute inset-0 flex items-center justify-center bg-foreground/50 text-sm font-medium text-background">+{more}</span>
                )}
              </button>
            ))}
          </div>
        )}
        {host && source && (
          <a href={source} target="_blank" rel="noreferrer" className="mt-auto hidden text-xs text-muted-foreground hover:underline md:block">
            {t('overview.home.fromListing', 'Från annonsen hos {{host}}', { host })}
          </a>
        )}
        {isMobile && (
          <Button variant={quiet ? 'outline' : 'default'} className="mt-2 h-12" onClick={() => onOpenDrawing({ roomId: room ?? undefined })} data-testid="home-band-open">
            {t('overview.home.look', 'Titta på ritningen')}
          </Button>
        )}
      </div>
      <PhotoZoom
        srcs={zoom?.list.map((p) => p.url) ?? []}
        index={zoom?.index ?? null}
        captions={zoom?.list.map((p) => names.get(p.roomId))}
        onIndex={(index) => setZoom((z) => (z ? { ...z, index } : z))}
        onClose={() => setZoom(null)}
      />
    </section>
  );
}
