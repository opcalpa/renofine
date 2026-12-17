/**
 * One instruction at a time, and the lap is its own way around (kort instruktioner-en-lista-tva-linser, 18 nov):
 * "Kök › Diskmaskin" says where you are and the room's name shows all of it, the sort is a word that filters,
 * and one pair of arrows goes to the next. The arrows always show: a swipe from the edge is Android's back.
 */
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { WORK_CATEGORY_LABEL_KEYS } from "@/lib/workCategories";
import { lapSorts, type Lap, type LapPicture } from "./lapEntries";
import { useWorkerSend } from "./workerSendStore";

interface Props {
  laps: Lap[];
  roomName: string | null;
  /** 'all' or one sort. */
  sort: string;
  index: number;
  onSort: (sort: string) => void;
  onIndex: (index: number) => void;
  original: boolean;
  onToggleOriginal: (() => void) | null;
  /** The job a question about this instruction lands on, when the card knows it. */
  askTaskId?: string | null;
  /** Draws one of the instruction's pictures; null when it cannot (no plan, no wall data). */
  renderPicture?: (picture: LapPicture, big: boolean) => ReactNode | null;
  /** "Hela ritningen" in an enlarged plan picture: the full plan, as a last resort. */
  onWholePlan?: (roomId: string | null) => void;
}

export function InstructionLap({ laps, roomName, sort, index, onSort, onIndex, original, onToggleOriginal, askTaskId = null, renderPicture, onWholePlan }: Props) {
  const { t } = useTranslation();
  const [pic, setPic] = useState(0);
  const [big, setBig] = useState(false);
  const swipeFrom = useRef<number | null>(null);
  const setCurrent = useWorkerSend((s) => s.setCurrent);
  const shown = sort === "all" ? laps : laps.filter((l) => l.sort === sort);
  const at = Math.max(0, Math.min(index, shown.length - 1));
  const lap = shown[at] as Lap | undefined;
  const sortLabel = (s: string) =>
    s === "all"
      ? t("worker.lap.all", "Alla")
      : s === "room"
        ? t("worker.lap.sortRoom", "Rummet")
        : s === "wall"
          ? t("worker.lap.sortWall", "Väggar")
          : s === "photos"
            ? t("worker.lap.sortPhotos", "Foton")
          : WORK_CATEGORY_LABEL_KEYS[s]
            ? t(WORK_CATEGORY_LABEL_KEYS[s])
            : t("worker.lap.sortOther", "Övrigt");
  const room = lap?.place ?? roomName ?? t("worker.planNoteRoom", "Rummet");
  const thing =
    lap?.kind === "room" ? t("worker.lap.wholeRoom", "Hela rummet") : lap?.kind === "wall" ? t("worker.planNoteWall", "Vägg") : lap?.photo ? t("worker.lap.picPhoto", "Foto") : lap?.thing ?? "";
  // A new instruction starts on its first picture (beslut 18 nov § 29).
  const step = (d: number) => {
    setPic(0);
    onIndex((at + d + shown.length) % shown.length);
  };
  const pictures = (lap?.pictures ?? [])
    .map((p) => ({ p, card: renderPicture?.(p, false) ?? null }))
    .filter((x) => x.card !== null);
  const picAt = Math.min(pic, Math.max(0, pictures.length - 1));
  const current = pictures[picAt];
  const pictureName = (p: LapPicture) =>
    p.kind === "photo"
      ? t("worker.lap.picPhoto", "Foto")
      : p.kind === "home"
        ? t("worker.lap.picHome", "Var i bostaden")
        : p.kind === "room"
          ? t("worker.lap.picRoom", "Rummet")
          : t("worker.lap.picWall", "Väggvy");
  // Fråga at the bottom starts about the instruction on screen (Carl 18 nov: one Fråga, not two).
  const label = `${room} › ${thing}`;
  useEffect(() => {
    setCurrent({ label, taskId: askTaskId });
  }, [label, askTaskId, setCurrent]);
  useEffect(() => setPic(0), [lap?.key]);
  if (!lap) return null;

  return (
    <div className="overflow-hidden rounded-xl border" data-testid="worker-instruction-lap">
      {current && (
        <div className="border-b bg-white">
          <div
            className="relative h-[210px] touch-pan-y"
            onPointerDown={(e) => (swipeFrom.current = e.clientX)}
            onPointerUp={(e) => {
              const from = swipeFrom.current;
              swipeFrom.current = null;
              if (from === null || pictures.length < 2) return;
              const dx = e.clientX - from;
              // Swiping the picture moves among this instruction's pictures only, and never rolls over (§ 29).
              if (dx < -40) setPic(Math.min(pictures.length - 1, picAt + 1));
              if (dx > 40) setPic(Math.max(0, picAt - 1));
            }}
            data-testid="worker-lap-picture"
          >
            {current.card}
            <span className="pointer-events-none absolute left-2 top-2 rounded-md border bg-white/90 px-1.5 py-0.5 text-[11px] text-muted-foreground">
              {pictureName(current.p)}
            </span>
            <button
              type="button"
              onClick={() => setBig(true)}
              aria-label={t("worker.lap.enlarge", "Visa större")}
              className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-lg border bg-white/95"
              data-testid="worker-lap-enlarge"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
          {pictures.length > 1 && (
            <div className="flex justify-center gap-1.5 py-2" data-testid="worker-lap-dots">
              {pictures.map((x, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPic(i)}
                  aria-label={pictureName(x.p)}
                  className={`h-2 w-2 rounded-full ${i === picAt ? "bg-foreground" : "bg-muted-foreground/40"}`}
                />
              ))}
            </div>
          )}
        </div>
      )}
      <div className="space-y-3 px-3 py-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 truncate text-[13px] font-semibold uppercase tracking-wide text-foreground">
          <button type="button" className="uppercase text-primary underline underline-offset-2" onClick={() => onSort("all")} data-testid="worker-lap-room">
            {room}
          </button>
          <span aria-hidden="true"> › </span>
          <span>{thing}</span>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="flex min-h-8 shrink-0 items-center gap-1 rounded-full border bg-background px-3 text-sm font-medium" data-testid="worker-lap-sort">
              {sortLabel(sort)} <span className="tabular-nums text-muted-foreground">{shown.length}</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[12rem]">
            {[{ sort: "all", count: laps.length }, ...lapSorts(laps)].map((s) => (
              <DropdownMenuItem key={s.sort} onSelect={() => onSort(s.sort)} className="flex justify-between gap-4" data-testid={`worker-lap-sort-${s.sort}`}>
                <span>{sortLabel(s.sort)}</span>
                <span className="tabular-nums text-muted-foreground">{s.count}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <p className="whitespace-pre-wrap text-lg leading-relaxed" data-testid="worker-lap-text">
        {(original && lap.original) || lap.text}
      </p>

      <div className="flex items-center justify-between">
        <button type="button" onClick={() => step(-1)} aria-label={t("worker.lap.prev", "Föregående instruktion")} className="flex h-11 w-11 items-center justify-center rounded-lg border bg-background" disabled={shown.length < 2}>
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span className="text-[15px] tabular-nums" data-testid="worker-lap-counter">
          {t("worker.lap.counter", "{{n}} av {{total}}", { n: at + 1, total: shown.length })}
        </span>
        <button type="button" onClick={() => step(1)} aria-label={t("worker.lap.next", "Nästa instruktion")} className="flex h-11 w-11 items-center justify-center rounded-lg border bg-background" disabled={shown.length < 2} data-testid="worker-lap-next">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {onToggleOriginal && (
        <button type="button" className="text-xs text-muted-foreground underline-offset-2 hover:underline" onClick={onToggleOriginal} data-testid="worker-instructions-original">
          {original ? t("worker.showTranslated", "Visa översatt") : t("worker.showOriginal", "Visa original")}
        </button>
      )}
      </div>
      <Dialog open={big && !!current} onOpenChange={setBig}>
        <DialogContent size="4xl" className="gap-3 p-3 md:p-4">
          <DialogTitle className="text-base font-medium">{`${room} › ${thing}`}</DialogTitle>
          {current && <div className="h-[60dvh] bg-white">{renderPicture?.(current.p, true)}</div>}
          {current && (current.p.kind === "room" || current.p.kind === "home") && onWholePlan && (
            <button
              type="button"
              onClick={() => {
                setBig(false);
                onWholePlan(current.p.kind === "room" || current.p.kind === "home" ? current.p.roomId : null);
              }}
              className="self-center text-sm underline underline-offset-4"
            >
              {t("worker.lap.wholePlan", "Hela ritningen")}
            </button>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
