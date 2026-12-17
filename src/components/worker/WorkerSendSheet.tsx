/**
 * The worker's two sheets behind the bar at the bottom (beslut-fable-2026-11-18-hantverkarens-sida § 9–24):
 *
 * - Rapportera is the state of the day. Everything is optional and any one thing is enough: a photo (one is
 *   suggested, more may follow), hours, a line or a voice clip, material for tomorrow. "Arbetet är klart" is
 *   always there as the second way, and asks first: the firm looks and approves.
 * - Fråga is the conversation with the firm, newest last, and what he says now. It may be about one
 *   instruction ("Om: Kök › Vägg mot hall") and may carry material. It always owes an answer.
 *
 * Both send one report to worker-send-report, which files the words, photos, hours and material where the
 * firm already reads them (Från fältet).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Camera, Loader2, Mic, Plus, Square, X } from "lucide-react";
import { toast } from "sonner";
import { Drawer, DrawerContent, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { analytics, AnalyticsEvents } from "@/lib/analytics";
import { useWorkerSend } from "./workerSendStore";
import { useVoiceClip } from "./useVoiceClip";
import { MaterialRows, materialItems, type MaterialRow } from "./MaterialRows";
import { MyThreadCard, type ThreadEntry } from "./MyThreadCard";
import { MyHoursCard, type MyHoursEntry } from "./MyHoursCard";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

interface Props {
  token: string;
  tasks: { id: string; title: string }[];
  canCreatePurchases: boolean;
  thread: ThreadEntry[];
  previousVisitAt: string | null;
  myHours: MyHoursEntry[];
  onSent: () => void;
}

export function WorkerSendSheet({ token, tasks, canCreatePurchases, thread, previousVisitAt, myHours, onSent }: Props) {
  const { t } = useTranslation();
  const { mode, about, close, dropAbout } = useWorkerSend();
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [hours, setHours] = useState(0);
  const [rows, setRows] = useState<MaterialRow[]>([]);
  const [sending, setSending] = useState(false);
  const [askDone, setAskDone] = useState(false);
  const [doneTask, setDoneTask] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const voice = useVoiceClip(useCallback(() => toast.error(t("worker.micDenied", "Mikrofonen är inte tillåten")), [t]));

  const previews = useMemo(() => photos.map((p) => URL.createObjectURL(p)), [photos]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const reset = () => {
    setText("");
    setPhotos([]);
    setHours(0);
    setRows([]);
    setAskDone(false);
    setDoneTask(null);
    voice.clear();
  };

  const isAsk = mode === "ask";
  const items = materialItems(rows);
  const hasContent = !!text.trim() || photos.length > 0 || !!voice.clip || (!isAsk && hours > 0) || items.length > 0;
  const taskId = about?.taskId ?? (tasks.length === 1 ? tasks[0].id : null);

  const send = async (done = false) => {
    if (sending || voice.recording) return;
    const fd = new FormData();
    fd.append("token", token);
    const forTask = done ? doneTask ?? taskId : taskId;
    if (forTask) fd.append("taskId", forTask);
    // The instruction it is about stays with the words, so the firm reads which thing he means.
    const words = text.trim();
    if (words || (isAsk && about)) fd.append("text", about && isAsk ? `${about.label}: ${words}`.replace(/:\s*$/, "") : words);
    photos.forEach((p) => fd.append("photo", p));
    if (voice.clip) fd.append("voice", voice.clip, `voice-${Date.now()}.webm`);
    if (!isAsk && hours > 0) fd.append("hours", String(hours));
    if (items.length > 0) fd.append("purchaseItems", JSON.stringify(items));
    if (done) fd.append("done", "true");
    if (isAsk) fd.append("ask", "true");
    setSending(true);
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/worker-send-report`, {
        method: "POST",
        headers: { Authorization: `Bearer ${SUPABASE_ANON_KEY}`, apikey: SUPABASE_ANON_KEY },
        body: fd,
      });
      if (!res.ok) throw new Error(`report failed: ${res.status}`);
      analytics.capture(AnalyticsEvents.FIELD_REPORT_SENT, {
        sheet: isAsk ? "ask" : "report",
        done,
        photo_count: photos.length,
        has_voice: !!voice.clip,
        has_text: !!words,
        has_hours: !isAsk && hours > 0,
        material_rows: items.length,
      });
      toast.success(done ? t("worker.send.sentDone", "Skickat som klart. Firman tittar och godkänner.") : t("worker.send.sent", "Skickat"));
      reset();
      close();
      onSent();
    } catch (err) {
      console.error("Worker send failed:", err);
      toast.error(t("common.error", "Kunde inte skicka"));
    } finally {
      setSending(false);
    }
  };

  const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const busy = sending || voice.recording;

  const speak = (
    <div className="flex items-start gap-2">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={isAsk ? t("worker.send.askPlaceholder", "Skriv eller prata") : t("worker.send.reportPlaceholder", "Skriv eller prata, om du vill")}
        className="min-h-[52px] flex-1 resize-none text-base"
        rows={2}
        disabled={sending}
        data-testid="worker-send-text"
      />
      <button
        type="button"
        onClick={voice.recording ? voice.stop : () => void voice.start()}
        aria-label={voice.recording ? t("worker.send.stopRecording", "Sluta spela in") : t("field.voice", "Spela in")}
        className={`flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border ${voice.recording ? "border-destructive text-destructive" : "bg-background"}`}
      >
        {voice.recording ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
      </button>
    </div>
  );

  const voiceLine = (voice.recording || voice.clip) && (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      {voice.recording
        ? t("worker.send.recording", "Spelar in {{time}}", { time: clock(voice.seconds) })
        : t("worker.send.voiceKept", "Röstmeddelande {{time}}, skickas med", { time: clock(voice.seconds) })}
      {voice.clip && (
        <button type="button" onClick={voice.clear} className="underline underline-offset-2">
          {t("worker.send.removeVoice", "Ta bort")}
        </button>
      )}
    </p>
  );

  const fileInput = (
    <input
      ref={fileRef}
      type="file"
      accept="image/*"
      multiple
      className="hidden"
      onChange={(e) => {
        const picked = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (picked.length) setPhotos((p) => [...p, ...picked].slice(0, 5));
      }}
      data-testid="worker-send-photo-input"
    />
  );

  const thumbs = photos.length > 0 && (
    <div className="flex flex-wrap gap-2">
      {previews.map((src, i) => (
        <div key={src} className="relative">
          <img src={src} alt="" className={isAsk ? "h-16 w-16 rounded-lg object-cover" : "h-28 w-28 rounded-xl object-cover"} />
          <button
            type="button"
            onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}
            aria-label={t("worker.send.removePhoto", "Ta bort fotot")}
            className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border bg-background"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      {photos.length < 5 && (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label={t("worker.send.morePhoto", "Ett foto till")}
          className={`flex items-center justify-center rounded-xl border border-dashed bg-background text-muted-foreground ${isAsk ? "h-16 w-16" : "h-28 w-14"}`}
        >
          <Plus className="h-5 w-5" />
        </button>
      )}
    </div>
  );

  return (
    <>
      <Drawer open={mode !== null} onOpenChange={(o) => !o && close()}>
        <DrawerContent className="max-h-[92dvh]" data-testid={isAsk ? "worker-ask-sheet" : "worker-report-sheet"}>
          <div className="mx-auto flex w-full max-w-lg flex-col gap-4 overflow-y-auto px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-2">
            <div>
              <DrawerTitle className="rf-display text-2xl font-normal">
                {isAsk ? t("worker.send.askTitle", "Fråga") : t("worker.send.reportTitle", "Läget")}
              </DrawerTitle>
              <DrawerDescription className="text-sm text-muted-foreground">
                {isAsk
                  ? t("worker.send.askSub", "Firman får frågan och svarar här.")
                  : t("worker.send.reportSub", "Ett av dem räcker.")}
              </DrawerDescription>
            </div>

            {isAsk && thread.length > 0 && <MyThreadCard entries={thread} previousVisitAt={previousVisitAt} />}

            {isAsk && about && (
              <div className="flex items-center gap-1 self-start rounded-full border border-[#2563eb] py-1 pl-3 pr-1 text-sm text-[#1d4ed8]" data-testid="worker-ask-about">
                {t("worker.send.about", "Om: {{label}}", { label: about.label })}
                <button type="button" onClick={dropAbout} aria-label={t("worker.send.aboutRemove", "Inte om den här saken")} className="flex h-7 w-7 items-center justify-center">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {fileInput}

            {!isAsk &&
              (photos.length === 0 ? (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex h-28 w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed bg-background text-[15px] text-muted-foreground"
                  data-testid="worker-send-photo"
                >
                  <Camera className="h-6 w-6" />
                  {t("worker.send.photoHint", "Ett foto, om du vill")}
                </button>
              ) : (
                thumbs
              ))}

            {!isAsk && (
              <div className="flex items-center gap-3">
                <span className="flex-1 text-[15px] font-medium">{t("worker.send.hours", "Timmar i dag")}</span>
                <button type="button" onClick={() => setHours((h) => Math.max(0, h - 0.5))} aria-label={t("worker.send.lessHours", "Färre timmar")} className="h-12 w-12 rounded-xl border bg-background text-xl" data-testid="worker-hours-less">
                  −
                </button>
                <span className="w-12 text-center font-mono text-lg tabular-nums" data-testid="worker-hours">
                  {hours > 0 ? String(hours).replace(".", ",") : "–"}
                </span>
                <button type="button" onClick={() => setHours((h) => Math.min(24, h + 0.5))} aria-label={t("worker.send.moreHours", "Fler timmar")} className="h-12 w-12 rounded-xl border bg-background text-xl" data-testid="worker-hours-more">
                  +
                </button>
              </div>
            )}

            {!isAsk && myHours.length > 0 && <MyHoursCard entries={myHours} />}

            {speak}
            {voiceLine}

            {isAsk && (
              <>
                {thumbs}
                {photos.length === 0 && (
                  <button type="button" onClick={() => fileRef.current?.click()} className="flex min-h-10 items-center gap-1.5 self-start text-[15px] text-primary">
                    <Camera className="h-4 w-4" />
                    {t("worker.send.addPhoto", "Foto")}
                  </button>
                )}
              </>
            )}

            {canCreatePurchases && <MaterialRows rows={rows} onChange={setRows} disabled={sending} />}

            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => void send()}
                disabled={!hasContent || busy}
                className="flex h-[52px] items-center justify-center gap-2 rounded-xl bg-primary text-base font-medium text-primary-foreground disabled:opacity-50"
                data-testid="worker-send"
              >
                {sending && <Loader2 className="h-4 w-4 animate-spin" />}
                {isAsk ? t("worker.send.send", "Skicka") : t("worker.send.sendReport", "Skicka lägesrapport")}
              </button>
              {!isAsk && (
                <button
                  type="button"
                  onClick={() => {
                    setDoneTask(taskId);
                    setAskDone(true);
                  }}
                  disabled={busy}
                  className="min-h-11 self-center px-3 text-[15px] text-primary underline underline-offset-4"
                  data-testid="worker-done"
                >
                  {t("worker.send.done", "Arbetet är klart")}
                </button>
              )}
            </div>
          </div>
        </DrawerContent>
      </Drawer>

      <AlertDialog open={askDone} onOpenChange={setAskDone}>
        <AlertDialogContent data-testid="worker-done-confirm">
          <AlertDialogHeader>
            <AlertDialogTitle className="rf-display text-xl font-normal">
              {doneTask && tasks.find((tk) => tk.id === doneTask)
                ? t("worker.send.doneTitleJob", "Är {{job}} klart?", { job: tasks.find((tk) => tk.id === doneTask)?.title })
                : t("worker.send.doneTitle", "Vilket arbete är klart?")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[15px]">
              {t("worker.send.doneBody", "Firman tittar och godkänner. Det du fyllt i följer med.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {tasks.length > 1 && (
            <div className="flex flex-col gap-2">
              {tasks.map((tk) => (
                <button
                  key={tk.id}
                  type="button"
                  onClick={() => setDoneTask(tk.id)}
                  className={`min-h-11 rounded-lg border px-3 text-left text-[15px] ${doneTask === tk.id ? "border-primary bg-primary/5" : ""}`}
                >
                  {tk.title}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={!doneTask || sending}
              onClick={() => void send(true)}
              className="flex h-[52px] items-center justify-center gap-2 rounded-xl bg-primary text-base font-medium text-primary-foreground disabled:opacity-50"
              data-testid="worker-done-yes"
            >
              {sending && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("worker.send.doneYes", "Ja, skicka som klart")}
            </button>
            <button type="button" onClick={() => setAskDone(false)} className="h-12 rounded-xl border text-base">
              {t("worker.send.doneNo", "Inte än")}
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
