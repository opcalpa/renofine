import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2, Send, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tile } from "@/components/shared/Tile";
import { PinnedImage, type ImagePin } from "@/components/shared/PinnedImage";
import { WORKER_LANGUAGES } from "@/components/project/team/invite-wizard/WizardStep4Contact";
import { WorkerSuccess } from "@/components/project/team/invite-wizard/InviteWizard";
import { submitInvite, type WorkerSubmitResult } from "@/components/project/team/invite-wizard/submitInvite";
import { createWholeJobTask } from "@/components/project/team/invite-wizard/wholeJobTask";
import type { InviteWizardState } from "@/components/project/team/invite-wizard/types";
import { GuestLoginPrompt } from "@/components/guest/GuestLoginPrompt";
import { jobTitleFromText, withPinLine } from "./quickSendText";

/**
 * Kilen c (12 nov): a photo with an instruction, sent to a worker in four touches. Fota, skriv, vem, skickat.
 * Under the hood it is the same job the send dialog makes: a task (made quietly), the photo as its
 * instruction image with numbered pins, and the worker's link (the same one if they already have it).
 * The text is the task's description, which the worker reads right above the photo (translated); the
 * image carries no caption of its own, so the same words never stand twice.
 */

interface WorkerLink {
  id: string;
  worker_name: string;
  worker_phone: string | null;
  worker_email: string | null;
  worker_language: string | null;
  assigned_task_ids: string[] | null;
}

const NEW = "new";

export function QuickSendPhotoTile({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <Tile
      icon={<Camera className="h-3.5 w-3.5" />}
      kicker={t("quickSend.kicker", "Till hantverkare")}
      value={t("quickSend.value", "Skicka ett foto")}
      sub={t("quickSend.sub", "Fota, skriv vad som ska göras, välj vem")}
      active={open}
      ariaExpanded={open}
      onClick={onToggle}
      className="border-dashed bg-background shadow-none"
      testId="quick-send-tile"
    />
  );
}

export function QuickSendPhoto({
  projectId,
  onSent,
  isGuest = false,
}: {
  projectId: string;
  onSent?: () => void;
  /** A guest's link would leave a project nobody can get back to: the address comes first (the guest wall). */
  isGuest?: boolean;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLDivElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [pins, setPins] = useState<ImagePin[]>([]);
  const [text, setText] = useState("");
  const [who, setWho] = useState<string>("");
  const [contact, setContact] = useState({ name: "", phone: "", email: "", language: "sv" });
  const [sending, setSending] = useState(false);
  // The same job to the same person a moment ago: asked once before it goes again.
  const [sameAsBefore, setSameAsBefore] = useState(false);
  const [wallOpen, setWallOpen] = useState(false);
  const [result, setResult] = useState<{ res: WorkerSubmitResult; phone: string; email: string; name: string } | null>(null);

  const { data: links = [], isFetched } = useQuery({
    queryKey: ["quick-send-links", projectId],
    queryFn: async (): Promise<WorkerLink[]> => {
      const { data, error } = await supabase
        .from("worker_access_tokens")
        .select("id, worker_name, worker_phone, worker_email, worker_language, assigned_task_ids, expires_at")
        .eq("project_id", projectId)
        .is("revoked_at", null)
        .order("created_at", { ascending: false });
      if (error) {
        console.error("Failed to load worker links:", error);
        return [];
      }
      const now = Date.now();
      return (data ?? []).filter((row) => !row.expires_at || new Date(row.expires_at).getTime() > now);
    },
  });

  // The one picked is the latest link, once the list is in; "Någon ny" only when there is nobody.
  useEffect(() => {
    if (!who && isFetched) setWho(links.length > 0 ? links[0].id : NEW);
  }, [links, who, isFetched]);

  // The photo lands under the tile; bring it into view so the sender sees it came with.
  useEffect(() => {
    if (preview) photoRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [preview]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const pickFile = (picked: File | undefined) => {
    if (!picked) return;
    if (preview) URL.revokeObjectURL(preview);
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
    setPins([]);
  };

  const addPin = (point: ImagePin) => {
    const n = pins.length + 1;
    setPins((prev) => [...prev, point]);
    setText((prev) => withPinLine(prev, n));
  };

  const chosen = links.find((l) => l.id === who) ?? null;
  useEffect(() => setSameAsBefore(false), [text, who]);
  const newContactOk = contact.name.trim() && (contact.phone.trim() || contact.email.trim());
  const canSend = !!file && !!text.trim() && (chosen ? true : !!newContactOk) && !sending;

  const reset = () => {
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview(null);
    setPins([]);
    setText("");
    setResult(null);
  };

  const send = async () => {
    if (!file || !canSend) return;
    if (isGuest) {
      setWallOpen(true);
      return;
    }
    setSending(true);
    try {
      const title = jobTitleFromText(text, t("quickSend.fallbackTitle", "Jobb enligt foto"));
      if (chosen && !sameAsBefore && (chosen.assigned_task_ids ?? []).length > 0) {
        const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
        const { data: recent } = await supabase
          .from("tasks")
          .select("id")
          .eq("project_id", projectId)
          .eq("title", title)
          .gte("created_at", since)
          .in("id", chosen.assigned_task_ids ?? []);
        if (recent && recent.length > 0) {
          setSameAsBefore(true);
          return;
        }
      }
      const task = await createWholeJobTask(
        projectId,
        title,
        text.trim(),
        false,
      );

      const person = chosen
        ? {
            name: chosen.worker_name,
            phone: chosen.worker_phone ?? "",
            email: chosen.worker_email ?? "",
            language: chosen.worker_language ?? "sv",
          }
        : { ...contact, name: contact.name.trim(), phone: contact.phone.trim(), email: contact.email.trim() };

      const state: InviteWizardState = {
        step: 3,
        persona: "worker",
        profession: null,
        mode: "own",
        scope: { rule: "assigned" },
        pmSubType: null,
        expiresAt: null,
        workerAccess: {
          taskIds: [task.id],
          canProposePurchases: true,
          canLogPurchases: false,
          taskOverrides: new Map(),
          instructionImages: new Map([
            [
              task.id,
              [{ localId: crypto.randomUUID(), source: "upload", file, previewUrl: preview ?? "", description: "", pins }],
            ],
          ]),
        },
        contact: { ...person, welcomeMessage: "" },
      };
      const res = await submitInvite(state, {
        projectId,
        existingMemberEmails: new Set(),
        existingInvitationEmails: new Set(),
      });
      if (res.kind !== "worker") return;
      setResult({ res, phone: person.phone, email: person.email, name: person.name });
      queryClient.invalidateQueries({ queryKey: ["tasks", projectId] });
      queryClient.invalidateQueries({ queryKey: ["site-report-tasks", projectId] });
      queryClient.invalidateQueries({ queryKey: ["quick-send-links", projectId] });
      onSent?.();
    } catch (err) {
      console.error("Quick send failed:", err);
      toast.error(t("quickSend.failed", "Kunde inte skicka. Försök igen."));
    } finally {
      setSending(false);
    }
  };

  if (result) {
    return (
      <section className="space-y-3" data-testid="quick-send-done">
        <p className="text-sm font-medium">
          {t("quickSend.sentTo", "Skickat till {{name}}", { name: result.name })}
        </p>
        <WorkerSuccess result={result.res} phone={result.phone} email={result.email} />
        <Button type="button" variant="outline" size="sm" onClick={reset}>
          <Camera className="mr-1.5 h-4 w-4" />
          {t("quickSend.another", "Skicka ett foto till")}
        </Button>
      </section>
    );
  }

  return (
    <section className="space-y-4" data-testid="quick-send">
      {isGuest && <GuestLoginPrompt open={wallOpen} onOpenChange={setWallOpen} action="share_rfq" projectId={projectId} />}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          pickFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {!preview ? (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-sm text-muted-foreground hover:bg-muted/40"
          data-testid="quick-send-pick"
        >
          <Camera className="h-6 w-6" />
          {t("quickSend.pick", "Ta en bild eller välj en du har")}
        </button>
      ) : (
        <div ref={photoRef} className="space-y-1.5">
          <div className="relative overflow-hidden rounded-lg border">
            <PinnedImage src={preview} pins={pins} onImageClick={addPin} className="bg-muted" />
            <button
              type="button"
              onClick={reset}
              aria-label={t("quickSend.removePhoto", "Ta bort bilden")}
              className="absolute right-2 top-2 rounded-full bg-background/90 p-1.5 text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{t("quickSend.pinHint", "Tryck på bilden för att sätta en siffra där något ska göras")}</span>
            {pins.length > 0 && (
              <button
                type="button"
                onClick={() => setPins((prev) => prev.slice(0, -1))}
                className="inline-flex shrink-0 items-center gap-1 hover:text-foreground"
              >
                <Undo2 className="h-3.5 w-3.5" />
                {t("quickSend.removePin", "Ta bort siffra {{n}}", { n: pins.length })}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="quick-send-text" className="text-xs font-medium">
          {t("quickSend.textLabel", "Vad ska göras?")}
        </label>
        <Textarea
          id="quick-send-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder={t("quickSend.textPlaceholder", "Byt kranen, behåll kakelplattorna runt om")}
        />
        <p className="text-xs text-muted-foreground">
          {t("quickSend.translated", "Hantverkaren läser det på sitt språk.")}
        </p>
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-medium">{t("quickSend.who", "Till vem?")}</span>
        <div className="flex flex-wrap gap-2">
          {links.map((link) => (
            <WhoChip key={link.id} active={who === link.id} onClick={() => setWho(link.id)}>
              {link.worker_name}
            </WhoChip>
          ))}
          <WhoChip active={who === NEW} onClick={() => setWho(NEW)}>
            {t("quickSend.someoneNew", "Någon ny")}
          </WhoChip>
        </div>
        {who === NEW && (
          <div className="grid gap-2 pt-1 md:grid-cols-2">
            <Input
              value={contact.name}
              onChange={(e) => setContact((c) => ({ ...c, name: e.target.value }))}
              placeholder={t("quickSend.name", "Namn")}
              aria-label={t("quickSend.name", "Namn")}
            />
            <Select value={contact.language} onValueChange={(language) => setContact((c) => ({ ...c, language }))}>
              <SelectTrigger aria-label={t("quickSend.language", "Språk")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WORKER_LANGUAGES.map((lang) => (
                  <SelectItem key={lang.code} value={lang.code}>
                    {lang.flag} {lang.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="tel"
              value={contact.phone}
              onChange={(e) => setContact((c) => ({ ...c, phone: e.target.value }))}
              placeholder={t("quickSend.phone", "Telefon")}
              aria-label={t("quickSend.phone", "Telefon")}
            />
            <Input
              type="email"
              value={contact.email}
              onChange={(e) => setContact((c) => ({ ...c, email: e.target.value }))}
              placeholder={t("quickSend.email", "eller e-post")}
              aria-label={t("quickSend.emailLabel", "E-post")}
            />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5 md:flex-row md:items-center md:justify-end md:gap-3">
        {sameAsBefore && chosen && (
          <span className="text-xs text-amber-700 dark:text-amber-400" data-testid="quick-send-same">
            {t("quickSend.sameAsBefore", "{{name}} fick samma jobb för mindre än en timme sedan. Skicka igen?", { name: chosen.worker_name })}
          </span>
        )}
        {!canSend && !sending && (
          <span className="text-xs text-muted-foreground">
            {!file
              ? t("quickSend.needPhoto", "Ta en bild först")
              : !text.trim()
                ? t("quickSend.needText", "Skriv vad som ska göras")
                : t("quickSend.needWho", "Skriv namn och telefon eller e-post")}
          </span>
        )}
        <Button type="button" onClick={send} disabled={!canSend} className="w-full md:w-auto" data-testid="quick-send-send">
          {sending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Send className="mr-1.5 h-4 w-4" />}
          {sameAsBefore ? t("quickSend.sendAgain", "Skicka ändå") : t("quickSend.send", "Skicka")}
        </Button>
      </div>
    </section>
  );
}

function WhoChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1 text-sm ${
        active ? "border-foreground bg-foreground text-background" : "hover:bg-muted/50"
      }`}
    >
      {children}
    </button>
  );
}
