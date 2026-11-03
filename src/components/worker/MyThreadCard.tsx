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
  createdAt: string;
  images: Array<{ id: string; url: string }>;
  taskTitle: string | null;
  isQuestion: boolean;
  answered: boolean;
  replies: ThreadReply[];
}

interface Props {
  entries: ThreadEntry[];
}

const VISIBLE = 4;

/**
 * "Mina meddelanden" — what the worker sent, read back, with the builder's
 * answer under each.
 *
 * Without it a question left the phone and never came back: Piotr asked about
 * the grout, reloaded, and both his question and Marek's answer were gone
 * (nattprov 3 nov). A thread nobody can read back is a phone call.
 */
export function MyThreadCard({ entries }: Props) {
  const { t, i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [showOriginal, setShowOriginal] = useState<Set<string>>(new Set());

  if (entries.length === 0) return null;

  const shown = expanded ? entries : entries.slice(0, VISIBLE);
  const when = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  const status = (e: ThreadEntry) => {
    if (e.replies.length > 0) return null;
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

  return (
    <div className="rounded-xl border bg-card p-3" data-testid="worker-thread">
      <h2 className="text-sm font-medium">{t("field.myMessages", "Mina meddelanden")}</h2>

      <ul className="mt-2 divide-y">
        {shown.map((e) => (
          <li key={e.id} className="space-y-1.5 py-2 text-sm">
            <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
              <span className="min-w-0 truncate">
                {when(e.createdAt)}
                {e.taskTitle && ` · ${e.taskTitle}`}
              </span>
              <span className="shrink-0">{status(e)}</span>
            </div>
            {e.content.startsWith("🎤") ? (
              <audio controls src={e.content.replace("🎤 ", "")} className="h-8 max-w-full" />
            ) : (
              e.content && <p className="whitespace-pre-wrap">{e.content}</p>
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
                <p className="text-xs text-muted-foreground">
                  {r.authorName} · {when(r.createdAt)}
                </p>
                <p className="whitespace-pre-wrap">
                  {r.translatedContent && !showOriginal.has(r.id) ? r.translatedContent : r.content}
                </p>
                {r.translatedContent && (
                  <button
                    type="button"
                    onClick={() => toggle(r.id)}
                    className="text-[10px] text-muted-foreground underline-offset-2 hover:underline"
                  >
                    {showOriginal.has(r.id)
                      ? t("worker.showTranslated", "Visa översatt")
                      : t("worker.showOriginal", "Visa original")}
                  </button>
                )}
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
