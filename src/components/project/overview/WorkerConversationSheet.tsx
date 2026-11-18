/**
 * One conversation per person (beslut-fable-2026-11-18-hantverkarens-sida § 14–15): everything said on a
 * link worker's jobs, his lines and the firm's, oldest first like a chat, the job's name on every line. A lens
 * over the same rows the job cards already show (comments.task_id), no thread of its own and no new table.
 * The firm writes to him here; the line lands on the job of the newest line, or his only job.
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentProfileId } from "@/hooks/useCurrentProfileId";
import { notifyCommentsChanged } from "@/lib/commentsChanged";

interface Line {
  id: string;
  content: string;
  createdAt: string;
  taskId: string | null;
  fromWorker: boolean;
  author: string;
  internal: boolean;
}

interface Props {
  projectId: string;
  workerName: string | null;
  onOpenChange: (open: boolean) => void;
}

export function WorkerConversationSheet({ projectId, workerName, onOpenChange }: Props) {
  const { t, i18n } = useTranslation();
  const profileId = useCurrentProfileId();
  const [lines, setLines] = useState<Line[] | null>(null);
  const [tasks, setTasks] = useState<Map<string, string>>(new Map());
  const [jobIds, setJobIds] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!workerName) return;
    setLines(null);
    const { data: links } = await supabase
      .from("worker_access_tokens")
      .select("assigned_task_ids")
      .eq("project_id", projectId)
      .eq("worker_name", workerName)
      .is("revoked_at", null);
    const ids = Array.from(new Set<string>((links ?? []).flatMap((l) => (l.assigned_task_ids ?? []) as string[])));
    setJobIds(ids);
    const [{ data: rows, error }, { data: taskRows }] = await Promise.all([
      ids.length
        ? supabase
            .from("comments")
            .select("id, content, created_at, task_id, author_display_name, report_id, internal")
            .eq("project_id", projectId)
            .in("task_id", ids)
            .order("created_at", { ascending: true })
            .limit(300)
        : supabase
            .from("comments")
            .select("id, content, created_at, task_id, author_display_name, report_id, internal")
            .eq("project_id", projectId)
            .eq("author_display_name", workerName)
            .order("created_at", { ascending: true })
            .limit(300),
      ids.length ? supabase.from("tasks").select("id, title").in("id", ids) : Promise.resolve({ data: [] as { id: string; title: string }[] }),
    ]);
    if (error) {
      console.error("Failed to load the worker's conversation:", error);
      toast.error(t("workerTalk.loadFailed", "Kunde inte läsa samtalet"));
      setLines([]);
      return;
    }
    setTasks(new Map((taskRows ?? []).map((r) => [r.id, r.title])));
    setLines(
      (rows ?? []).map((r) => ({
        id: r.id,
        content: r.content,
        createdAt: r.created_at,
        taskId: r.task_id,
        fromWorker: !!r.report_id || r.author_display_name === workerName,
        author: r.author_display_name || "",
        internal: !!r.internal,
      }))
    );
  }, [projectId, workerName, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const target = [...(lines ?? [])].reverse().find((l) => l.taskId)?.taskId ?? jobIds[0] ?? null;

  const send = async () => {
    if (!profileId || !text.trim() || !target) return;
    setSending(true);
    const { error } = await supabase.from("comments").insert({
      content: text.trim(),
      entity_type: "task",
      entity_id: target,
      task_id: target,
      project_id: projectId,
      created_by_user_id: profileId,
      is_resolved: true,
      visible_to_client: false,
    });
    setSending(false);
    if (error) {
      console.error("Failed to write to the worker:", error);
      toast.error(t("fieldInbox.answerFailed", "Kunde inte skicka svaret"));
      return;
    }
    setText("");
    notifyCommentsChanged(target);
    void load();
  };

  const when = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <Sheet open={!!workerName} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md" data-testid="worker-conversation">
        <SheetHeader className="border-b px-5 py-4 text-left">
          <SheetTitle className="rf-display text-2xl font-normal">{workerName}</SheetTitle>
          <SheetDescription>
            {t("workerTalk.sub", "Allt ni sagt om hans jobb. Skriv på svenska, han läser på sitt språk.")}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
          {lines === null ? (
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
          ) : lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("workerTalk.empty", "Inget sagt än.")}</p>
          ) : (
            lines.map((l) => (
              <div key={l.id} className={`flex max-w-[85%] flex-col gap-0.5 ${l.fromWorker ? "self-start" : "items-end self-end"}`} data-testid={l.fromWorker ? "worker-talk-his" : "worker-talk-ours"}>
                <span className="text-xs text-muted-foreground">
                  {[l.fromWorker ? workerName : l.author || t("workerTalk.you", "Du"), l.taskId ? tasks.get(l.taskId) : null, when(l.createdAt)]
                    .filter(Boolean)
                    .join(" · ")}
                  {l.internal && ` · ${t("workerTalk.firmOnly", "Bara firman")}`}
                </span>
                <span
                  className={`whitespace-pre-wrap rounded-xl px-3 py-2 text-sm leading-relaxed ${l.fromWorker ? "border bg-card" : "bg-[var(--rf-green-soft,#dce5dc)]"}`}
                >
                  {l.content}
                </span>
              </div>
            ))
          )}
        </div>
        <div className="flex gap-2 border-t px-5 py-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={1}
            placeholder={t("workerTalk.placeholder", "Skriv till {{name}}", { name: workerName })}
            className="min-h-11 flex-1 resize-none rounded-lg border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
            disabled={!target}
            data-testid="worker-talk-text"
          />
          <button
            type="button"
            onClick={() => void send()}
            disabled={sending || !text.trim() || !target}
            className="flex h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50"
            data-testid="worker-talk-send"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {t("fieldInbox.send", "Skicka")}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
