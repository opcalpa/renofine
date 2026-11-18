/**
 * What the firm said since he was here last, on top of the page (beslut 18 nov § 3): the newest line with
 * who and when; a tap opens the conversation. No new lines, no row.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ThreadEntry } from "./MyThreadCard";
import { useWorkerSend } from "./workerSendStore";

interface Line {
  id: string;
  author: string;
  text: string;
  at: string;
}

/** The firm's lines after the previous visit, newest first: their own lines and their answers to his. */
export function newFromFirm(thread: ThreadEntry[], previousVisitAt: string | null): Line[] {
  if (!previousVisitAt) return [];
  const lines: Line[] = [];
  for (const e of thread) {
    if (!e.isMine && e.createdAt > previousVisitAt) lines.push({ id: e.id, author: e.authorName, text: e.translatedContent || e.content, at: e.createdAt });
    for (const r of e.replies) {
      if (!r.isWorker && r.createdAt > previousVisitAt) lines.push({ id: r.id, author: r.authorName, text: r.translatedContent || r.content, at: r.createdAt });
    }
  }
  return lines.sort((a, b) => b.at.localeCompare(a.at));
}

export function WorkerWaitingRow({ lines }: { lines: Line[] }) {
  const { t, i18n } = useTranslation();
  const openAsk = useWorkerSend((s) => s.openAsk);
  const [seen, setSeen] = useState(false);
  if (lines.length === 0 || seen) return null;
  const top = lines[0];
  const time = new Date(top.at).toLocaleTimeString(i18n.language, { hour: "2-digit", minute: "2-digit" });
  return (
    <div className="mx-auto max-w-lg px-4 pt-3">
      <button
        type="button"
        onClick={() => {
          setSeen(true);
          openAsk();
        }}
        className="flex w-full items-start gap-2.5 rounded-xl border border-primary bg-[var(--rf-surface)] p-3 text-left"
        data-testid="worker-waiting-row"
      >
        <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] text-muted-foreground">
            {t("worker.send.waitingFrom", "{{name}} skrev · {{time}}", { name: top.author, time })}
            {lines.length > 1 && ` · ${t("field.newCount", { count: lines.length })}`}
          </span>
          <span className="line-clamp-2 block text-base leading-snug">{top.text}</span>
        </span>
      </button>
    </div>
  );
}
