/**
 * One instruction at a time, and the lap is its own way around (kort instruktioner-en-lista-tva-linser, 18 nov):
 * "Kök › Diskmaskin" says where you are and the room's name shows all of it, the sort is a word that filters,
 * and one pair of arrows goes to the next. The arrows always show: a swipe from the edge is Android's back.
 */
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronLeft, ChevronRight, MessageSquare } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { WORK_CATEGORY_LABEL_KEYS } from "@/lib/workCategories";
import { lapSorts, type Lap } from "./lapEntries";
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
}

export function InstructionLap({ laps, roomName, sort, index, onSort, onIndex, original, onToggleOriginal, askTaskId = null }: Props) {
  const { t } = useTranslation();
  const openAsk = useWorkerSend((s) => s.openAsk);
  const shown = sort === "all" ? laps : laps.filter((l) => l.sort === sort);
  if (shown.length === 0) return null;
  const at = Math.min(index, shown.length - 1);
  const lap = shown[at];
  const sortLabel = (s: string) =>
    s === "all"
      ? t("worker.lap.all", "Alla")
      : s === "room"
        ? t("worker.lap.sortRoom", "Rummet")
        : s === "wall"
          ? t("worker.lap.sortWall", "Väggar")
          : WORK_CATEGORY_LABEL_KEYS[s]
            ? t(WORK_CATEGORY_LABEL_KEYS[s])
            : t("worker.lap.sortOther", "Övrigt");
  const room = lap.place ?? roomName ?? t("worker.planNoteRoom", "Rummet");
  const thing =
    lap.kind === "room" ? t("worker.lap.wholeRoom", "Hela rummet") : lap.kind === "wall" ? t("worker.planNoteWall", "Vägg") : lap.thing;
  const step = (d: number) => onIndex((at + d + shown.length) % shown.length);

  return (
    <div className="space-y-3 rounded-lg border px-3 py-3" data-testid="worker-instruction-lap">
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
        <button
          type="button"
          onClick={() => openAsk({ label: `${room} › ${thing}`, taskId: askTaskId })}
          className="flex min-h-11 items-center gap-1.5 px-1 text-[15px] font-medium text-primary"
          data-testid="worker-lap-ask"
        >
          <MessageSquare className="h-4 w-4" />
          {t("worker.send.askTitle", "Fråga")}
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
  );
}
