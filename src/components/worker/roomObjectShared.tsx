/**
 * Shared bits for the worker instruction views (floor mini-map + wall elevation).
 * Category colours, title resolution, the tap-for-info card and the per-category
 * filter chips live here so both view layers render objects identically.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChefHat, Droplets, ExternalLink, Loader2, MessageCircleQuestion, Send, WashingMachine, Wind, Zap, type LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { WORK_CATEGORY_COLORS, WORK_CATEGORY_LABEL_KEYS, normalizeWorkCategory, workCategoryColor } from "@/lib/workCategories";

/** Trade icon per category (info-card pill), keyed on the canonical trade id. */
const CATEGORY_ICON: Record<string, LucideIcon> = {
  electrical: Zap,
  plumbing: Droplets,
  kitchen: ChefHat,
  ventilation: Wind,
  appliance: WashingMachine,
};

export const categoryIcon = (cat: string): LucideIcon | null =>
  CATEGORY_ICON[normalizeWorkCategory(cat) ?? ""] ?? null;

/** Common fields every placed room-item carries, regardless of view layer. */
export interface RoomObjectInfo {
  id: string;
  /** floor_map_shapes.id — the drawing object a worker question is tagged to. */
  drawingObjectId?: string | null;
  roomId: string | null;
  /** Assigned task id, or null for a room-wide object (shown to every task). */
  taskId?: string | null;
  category: string;
  subtype: string | null;
  title: string;
  installStatus: string;
  productLink: string | null;
  quantity: number | null;
  notes: string | null;
  /** Colour/material instruction from the drawing ("vit", "NCS S 3005-G80Y"). */
  finish?: string | null;
  /** Runtime translation of finish into the worker's language (WorkerView). */
  translatedFinish?: string | null;
  /** Runtime translation of the written instruction (notes). */
  translatedNotes?: string | null;
  /** Reference photo of the object, shown in the info card. */
  imageUrl?: string | null;
  /** The firm's photos on the instruction, and which picture shows first (beslut 18 nov § 27). */
  instructionPhotos?: { url: string }[];
  instructionFirst?: string;
}

/** Floor-plan placed object — absolute world position (x,y). */
export interface FloorPlanObject extends RoomObjectInfo {
  x: number;
  y: number;
}

/** Wall (elevation) placed object — positioned along a wall, in mm. */
export interface WallObject extends RoomObjectInfo {
  wallId: string;
  distanceFromWallStart: number;
  elevationBottom: number;
  width: number;
  height: number;
}

/** Per-wall finish instruction (material / treatment / color code). */
export interface WallSurface {
  wallId: string;
  roomId: string;
  material: string | null;
  treatment: string | null;
  treatmentColor: string | null;
  translatedMaterial?: string | null;
  translatedTreatment?: string | null;
}

/**
 * One wall face's band and paint as the planner set them (wall.sides), for a
 * line in the room's instructions: "Vägg mot Kök: kakel till 2 050 mm, ovanför
 * målat NCS S 0502-Y". Structured so the worker's language words it.
 */
export interface WallFinish {
  wallId: string;
  roomId: string;
  /** The room behind the wall, by name; null for an outer wall. */
  otherRoomName: string | null;
  lengthMM: number;
  band: { material: string; heightMM: number } | null;
  paint: string | null;
}

/** Wall-anchored text note placed in the wall view, in mm. */
export interface WallNote {
  id: string;
  wallId: string;
  roomId: string;
  text: string;
  /** Runtime translation into the worker's language (WorkerView), if any. */
  translatedText?: string | null;
  distanceFromWallStart: number;
  elevationBottom: number;
  width: number;
  height: number;
}

// Category → marker accent colour / label key. Sourced from the shared
// work-category registry (now includes kitchen, which the worker view used to
// miss and render grey) so the drawer and the worker see one colour language.
export const CATEGORY_COLORS = WORK_CATEGORY_COLORS;
export const CATEGORY_LABEL_KEYS = WORK_CATEGORY_LABEL_KEYS;

// Electrical subtype → i18n key (mirrors ELECTRICAL_ITEM_SUBTYPE_OPTIONS). Lets
// the worker see object titles in their own language for free (no AI), since the
// electrical catalog is fully translated. Other categories use the raw title.
const ELECTRICAL_SUBTYPE_KEYS: Record<string, string> = {
  single_outlet: "objects.electrical.singleOutlet",
  double_outlet: "objects.electrical.doubleOutlet",
  usb_outlet: "objects.electrical.usbOutlet",
  data_outlet: "objects.electrical.dataOutlet",
  tv_outlet: "objects.electrical.tvOutlet",
  light_switch: "objects.electrical.lightSwitch",
  dimmer_switch: "objects.electrical.dimmerSwitch",
  ceiling_lamp: "objects.electrical.ceilingLamp",
};

export const categoryColor = (cat: string): string => workCategoryColor(cat);

/** Resolve an object's display title — electrical enums via i18n, else raw/translated. */
export function useObjectTitle() {
  const { t } = useTranslation();
  return (o: RoomObjectInfo): string => {
    if (o.category === "electrical" && o.subtype && ELECTRICAL_SUBTYPE_KEYS[o.subtype]) {
      return t(ELECTRICAL_SUBTYPE_KEYS[o.subtype], o.title);
    }
    return o.title;
  };
}

/**
 * The tap-for-info card shown when a marker is selected.
 * When `token` is set (worker view, not owner preview) and the object is a real
 * drawing object, the worker can ask a question tagged to that object (W3).
 */
export function ObjectInfoCard({
  object,
  token,
}: {
  object: RoomObjectInfo;
  token?: string;
}) {
  const { t } = useTranslation();
  const objectTitle = useObjectTitle();
  const installed = object.installStatus === "installed";
  return (
    <div className="rounded-lg border border-border bg-background px-3 py-2 text-sm shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="font-medium text-foreground">{objectTitle(object)}</div>
        <span
          className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium text-white"
          style={{ backgroundColor: categoryColor(object.category) }}
        >
          {(() => {
            const Icon = categoryIcon(object.category);
            return Icon ? <Icon className="h-3 w-3" /> : null;
          })()}
          {t(CATEGORY_LABEL_KEYS[object.category] || "", object.category)}
        </span>
      </div>
      <div className="mt-1.5 space-y-1 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-full ${
              installed ? "bg-emerald-500 text-white" : "border border-muted-foreground/40"
            }`}
          >
            {installed && <Check className="h-2.5 w-2.5" />}
          </span>
          <span>
            {installed
              ? t("roomItems.installed", "Installed")
              : t("roomItems.planned", "Planned")}
          </span>
        </div>
        {object.quantity != null && (
          <div>
            {t("roomItems.quantity", "Qty")}: <span className="rf-num">×{object.quantity}</span>
          </div>
        )}
        {object.finish && (
          <div>
            {t("roomItems.finish", "Kulör/finish")}:{" "}
            <span className="text-foreground">{object.translatedFinish || object.finish}</span>
          </div>
        )}
        {object.notes && <div className="whitespace-pre-wrap" title={object.translatedNotes ? object.notes : undefined}>{object.translatedNotes || object.notes}</div>}
        {object.imageUrl && (
          <a href={object.imageUrl} target="_blank" rel="noopener noreferrer" className="block">
            <img
              src={object.imageUrl}
              alt=""
              loading="lazy"
              className="mt-1 max-h-32 w-full rounded-md border object-cover"
            />
          </a>
        )}
        {object.productLink && (
          <a
            href={object.productLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-primary hover:underline"
          >
            <ExternalLink className="h-3 w-3" />
            {t("roomItems.productLink", "Product link")}
          </a>
        )}
      </div>
      {token && object.drawingObjectId && (
        <AskQuestion token={token} drawingObjectId={object.drawingObjectId} />
      )}
    </div>
  );
}

/** Inline "ask a question about this object" affordance for the worker view. */
function AskQuestion({
  token,
  drawingObjectId,
}: {
  token: string;
  drawingObjectId: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const send = async () => {
    if (!message.trim() || sending) return;
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("worker-ask-question", {
        body: { token, drawingObjectId, message: message.trim() },
      });
      if (error || data?.error) throw new Error(data?.error || "Send failed");
      setMessage("");
      setOpen(false);
      setSent(true);
    } catch (err) {
      console.error("Ask question failed:", err);
      toast.error(t("roomItems.questionFailed", "Could not send question"));
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div className="mt-2 flex items-center gap-1.5 border-t pt-2 text-xs text-emerald-600">
        <Check className="h-3.5 w-3.5" />
        {t("roomItems.questionSent", "Question sent!")}
      </div>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 inline-flex items-center gap-1.5 border-t pt-2 text-xs font-medium text-primary hover:underline"
      >
        <MessageCircleQuestion className="h-3.5 w-3.5" />
        {t("roomItems.askQuestion", "Ask a question")}
      </button>
    );
  }

  return (
    <div className="mt-2 flex items-start gap-1.5 border-t pt-2">
      <textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder={t("roomItems.askPlaceholder", "What do you want to ask about this?")}
        rows={2}
        autoFocus
        className="flex-1 resize-none rounded-md border border-input bg-background px-2 py-1.5 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
        disabled={sending}
      />
      <button
        type="button"
        onClick={send}
        disabled={sending || !message.trim()}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground disabled:opacity-50"
      >
        {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}

/** Per-category filter chips. Shown by the caller only when >1 category is present. */
export function CategoryFilterChips({
  categories,
  hidden,
  onToggle,
}: {
  categories: string[];
  hidden: Set<string>;
  onToggle: (cat: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-1.5">
      {categories.map((cat) => {
        const active = !hidden.has(cat);
        const color = categoryColor(cat);
        return (
          <button
            key={cat}
            type="button"
            onClick={() => onToggle(cat)}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition ${
              active ? "border-transparent text-white" : "border-border bg-background text-muted-foreground"
            }`}
            style={active ? { backgroundColor: color } : undefined}
          >
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: active ? "rgba(255,255,255,0.9)" : color }}
            />
            {t(CATEGORY_LABEL_KEYS[cat] || "", cat)}
          </button>
        );
      })}
    </div>
  );
}
