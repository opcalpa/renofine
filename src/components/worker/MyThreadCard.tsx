import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Clock } from "lucide-react";

export interface ThreadReply {
  id: string;
  content: string;
  /** Runtime translation into the worker's language, next to the original. */
  translatedContent?: string | null;
  createdAt: string;
  authorName: string;
  isWorker: boolean;
}

export interface ThreadEntry {
  id: string;
  content: string;
  /** The builder's line in the worker's language; the worker's own lines are never translated. */
  translatedContent?: string | null;
  createdAt: string;
  images: Array<{ id: string; url: string }>;
  taskTitle: string | null;
  isQuestion: boolean;
  answered: boolean;
  replies: ThreadReply[];
  /** Sent from this link. False: the builder wrote it on the job card. */
  isMine: boolean;
  authorName: string;
}

interface Props {
  entries: ThreadEntry[];
  /** When the link was opened before this visit: what others wrote after it is "ny". */
  previousVisitAt?: string | null;
}

const VISIBLE = 4;

/**
 * Meddelanden: everything said about the worker's job, in one place under his composer, newest first
 * (beslut-fable-2026-11-08-hantverkaren-hor § 1). What he sent with the builder's answer under it, and
 * what the builder wrote on the job card. The room and list views below are the instructions; they show
 * no conversation, so where he looks never decides whether he hears.
 *
 * "Ny" is "since you were here last" (§ 2): the link is one person and the server knows the visit.
 */
export function MyThreadCard({ entries, previousVisitAt }: Props) {
  const { t, i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [showOriginal, setShowOriginal] = useState<Set<string>>(new Set());

  if (entries.length === 0) return null;

  const isNew = (createdAt: string, fromWorker: boolean) =>
    !!previousVisitAt && !fromWorker && createdAt > previousVisitAt;
  const newCount = entries.reduce(
    (n, e) => n + (isNew(e.createdAt, e.isMine) ? 1 : 0) + e.replies.filter((r) => isNew(r.createdAt, r.isWorker)).length,
    0
  );

  const shown = expanded ? entries : entries.slice(0, VISIBLE);
  // "i dag 11:24": a bare date next to "sedan i går" read as if the line came yesterday (blind review 8 nov).
  const when = (iso: string) => {
    const d = new Date(iso);
    const time = d.toLocaleTimeString(i18n.language, { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === new Date().toDateString()) return t("field.todayAt", "today {{time}}", { time });
    return d.toLocaleString(i18n.language, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };

  const sinceLabel = () => {
    if (!previousVisitAt) return "";
    const prev = new Date(previousVisitAt);
    const today = new Date();
    const dayDiff = Math.round(
      (new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() -
        new Date(prev.getFullYear(), prev.getMonth(), prev.getDate()).getTime()) /
        86_400_000
    );
    if (dayDiff === 0) {
      return t("field.newSinceTime", "since you were here {{time}}", {
        time: prev.toLocaleTimeString(i18n.language, { hour: "2-digit", minute: "2-digit" }),
      });
    }
    if (dayDiff === 1) return t("field.newSinceYesterday", "since you were here yesterday");
    return t("field.newSinceDate", "since you were here on {{date}}", {
      date: prev.toLocaleDateString(i18n.language, { day: "numeric", month: "short" }),
    });
  };

  const status = (e: ThreadEntry) => {
    if (!e.isMine || e.replies.length > 0) return null;
    if (e.isQuestion && !e.answered) {
      return (
        <span className="flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" />
          {t("field.threadWaiting", "Väntar på svar")}
        </span>
      );
    }
    return (
      <span className="flex items-center gap-1">
        <Check className="h-3.5 w-3.5 text-emerald-600" />
        {e.isQuestion ? t("field.threadSeen", "Sett, inget svar") : t("field.threadSent", "Framme hos firman")}
      </span>
    );
  };

  const toggle = (id: string) =>
    setShowOriginal((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const newMark = (
    <span className="shrink-0 text-[11px] font-medium text-[var(--rf-green)]" data-testid="worker-thread-new">
      {t("field.newMark", "new")}
    </span>
  );

  const translated = (id: string, content: string, translatedContent?: string | null) => (
    <>
      <p className="whitespace-pre-wrap">
        {translatedContent && !showOriginal.has(id) ? translatedContent : content}
      </p>
      {translatedContent && (
        <button
          type="button"
          onClick={() => toggle(id)}
          className="text-[10px] text-muted-foreground underline-offset-2 hover:underline"
        >
          {showOriginal.has(id) ? t("worker.showTranslated", "Visa översatt") : t("worker.showOriginal", "Visa original")}
        </button>
      )}
    </>
  );

  return (
    <div className="rounded-xl border bg-card p-3" data-testid="worker-thread">
      <h2 className="text-sm font-medium">
        {t("worker.messages", "Meddelanden")}
        {newCount > 0 && (
          <span className="font-normal text-muted-foreground">
            {" · "}
            {t("field.newCount", "{{count}} new", { count: newCount })} {sinceLabel()}
          </span>
        )}
      </h2>

      <ul className="mt-2 divide-y">
        {shown.map((e) => (
          <li key={e.id} className="space-y-1.5 py-2 text-sm" data-testid={e.isMine ? "worker-thread-mine" : "worker-thread-builder"}>
            <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
              <span className="min-w-0 truncate">
                {!e.isMine && e.authorName && `${e.authorName} · `}
                {when(e.createdAt)}
                {e.taskTitle && ` · ${e.taskTitle}`}
              </span>
              {isNew(e.createdAt, e.isMine) ? newMark : <span className="shrink-0">{status(e)}</span>}
            </div>
            {e.content.startsWith("🎤") ? (
              <audio controls src={e.content.replace("🎤 ", "")} className="h-8 max-w-full" />
            ) : (
              e.content && translated(e.id, e.content, e.isMine ? null : e.translatedContent)
            )}
            {e.images.length > 0 && (
              <div className="flex gap-1">
                {e.images.map((img) => (
                  <img key={img.id} src={img.url} alt="" className="h-14 w-14 rounded object-cover" />
                ))}
              </div>
            )}
            {e.replies.map((r) => (
              <div key={r.id} className="ml-3 border-l-2 border-primary/40 pl-2" data-testid="worker-thread-reply">
                <p className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                  <span className="min-w-0 truncate">
                    {r.authorName} · {when(r.createdAt)}
                  </span>
                  {isNew(r.createdAt, r.isWorker) && newMark}
                </p>
                {translated(r.id, r.content, r.translatedContent)}
              </div>
            ))}
          </li>
        ))}
      </ul>

      {entries.length > VISIBLE && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 min-h-[36px] w-full text-xs text-muted-foreground underline underline-offset-2"
        >
          {expanded
            ? t("common.showLess", "Visa färre")
            : t("field.showAllMessages", "Visa alla ({{count}})", { count: entries.length })}
        </button>
      )}
    </div>
  );
}
