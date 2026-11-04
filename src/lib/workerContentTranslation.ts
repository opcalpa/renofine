/**
 * Shared runtime translation for worker-facing free text.
 *
 * get-worker-data substitutes PERSISTENT translations (task/room/object titles,
 * descriptions, checklists) server-side. But a handful of free-text fields are
 * translated at RUNTIME via translate-comments so they stay fresh without a
 * re-invite: non-worker messages, the welcome message, wall-anchored notes,
 * object finish and instructions, the room's and walls' instructions from the
 * drawing, the walls' material and treatment, and instruction-image descriptions.
 * An instruction is translated from the text that stands now: a cached
 * translation of an older note would tell the worker the wrong thing.
 *
 * Both the real worker view (WorkerView) and the owner's faithful preview
 * (WorkerInstructionsView) run this exact pass, so the preview shows precisely
 * what the worker sees — no drift between two copies of the prefix protocol.
 */
import { supabase } from "@/integrations/supabase/client";

export const WELCOME_ID = "__welcome__";
export const WN_PREFIX = "wn:";
export const FIN_PREFIX = "fin:";
export const II_PREFIX = "ii:";
/** An object's written instruction. */
export const NT_PREFIX = "nt:";
/** A room's or wall's instruction from the drawing: `pn:<task's room id>:<index>`. */
export const PN_PREFIX = "pn:";
export const WSM_PREFIX = "wsm:";
export const WST_PREFIX = "wst:";

interface PlanNoteText { text: string; translatedText?: string | null }
interface ObjectText { id: string; finish?: string | null; notes?: string | null; translatedFinish?: string | null; translatedNotes?: string | null }
interface SurfaceText { wallId: string; material: string | null; treatment: string | null; translatedMaterial?: string | null; translatedTreatment?: string | null }

interface TranslatableData {
  welcomeMessage?: string | null;
  tasks: Array<{
    messages: Array<{ id: string; content: string; isWorker: boolean }>;
    instructionImages?: Array<{ id: string; description: string }>;
    roomId?: string | null;
    room?: { planNotes?: PlanNoteText[] } | null;
  }>;
  wallNotes?: Array<{ id: string; text?: string | null }> | null;
  floorPlanObjects?: ObjectText[] | null;
  wallObjects?: ObjectText[] | null;
  wallSurfaces?: SurfaceText[] | null;
  thread?: Array<{ replies: Array<{ id: string; content: string; isWorker: boolean }> }>;
}

/**
 * True when the language warrants runtime translation. Only Swedish is the source: the firm writes in
 * Swedish, so a worker who picks English needs it translated like any other language (nattprov 3 nov).
 */
export function needsRuntimeTranslation(lang: string | null | undefined): boolean {
  return !!lang && lang !== "sv";
}

/**
 * Collect every runtime-translatable field, translate them in one call, and
 * return a map keyed by the prefixed ids (WELCOME_ID / wn: / fin: / ii: / raw
 * message id). Returns an empty map on any failure — callers fall back to the
 * untranslated originals.
 */
export async function fetchWorkerRuntimeTranslations(
  data: TranslatableData,
  targetLanguage: string,
  /** The worker's link, when there is no signed-in user (the worker view). */
  workerToken?: string,
): Promise<Map<string, string>> {
  const items: Array<{ id: string; content: string }> = [];

  for (const task of data.tasks) {
    for (const m of task.messages) {
      if (!m.isWorker && m.content && !m.content.startsWith("🎤")) {
        items.push({ id: m.id, content: m.content });
      }
    }
    for (const img of task.instructionImages ?? []) {
      if (img.description?.trim()) items.push({ id: II_PREFIX + img.id, content: img.description });
    }
  }
  for (const entry of data.thread ?? []) {
    for (const r of entry.replies) {
      if (!r.isWorker && r.content && !r.content.startsWith("🎤")) items.push({ id: r.id, content: r.content });
    }
  }
  if (data.welcomeMessage) items.push({ id: WELCOME_ID, content: data.welcomeMessage });
  for (const n of data.wallNotes ?? []) {
    if (n.text?.trim()) items.push({ id: WN_PREFIX + n.id, content: n.text });
  }
  for (const o of [...(data.floorPlanObjects ?? []), ...(data.wallObjects ?? [])]) {
    if (o.finish?.trim()) items.push({ id: FIN_PREFIX + o.id, content: o.finish });
    if (o.notes?.trim()) items.push({ id: NT_PREFIX + o.id, content: o.notes });
  }
  for (const task of data.tasks) {
    task.room?.planNotes?.forEach((p, i) => {
      if (p.text.trim()) items.push({ id: `${PN_PREFIX}${task.roomId}:${i}`, content: p.text });
    });
  }
  for (const w of data.wallSurfaces ?? []) {
    if (w.material?.trim()) items.push({ id: WSM_PREFIX + w.wallId, content: w.material });
    if (w.treatment?.trim()) items.push({ id: WST_PREFIX + w.wallId, content: w.treatment });
  }
  // A room's notes come with each of its tasks: translate them once.
  const unique = [...new Map(items.map((i) => [i.id, i])).values()];

  if (unique.length === 0) return new Map();

  try {
    const { data: trData } = await supabase.functions.invoke("translate-comments", {
      body: { comments: unique, targetLanguage, workerToken },
    });
    if (!trData?.translations) return new Map();
    return new Map<string, string>(
      (trData.translations as Array<{ id: string; translatedContent: string }>).map((t) => [
        t.id,
        t.translatedContent,
      ]),
    );
  } catch {
    return new Map();
  }
}

interface ApplicableData {
  welcomeMessage?: string | null;
  tasks: Array<{
    messages: Array<{ id: string; translatedContent?: string | null }>;
    instructionImages?: Array<{ id: string; translatedDescription?: string | null }>;
    roomId?: string | null;
    room?: { planNotes?: PlanNoteText[] } | null;
  }>;
  wallNotes?: Array<{ id: string; translatedText?: string | null }> | null;
  floorPlanObjects?: ObjectText[] | null;
  wallObjects?: ObjectText[] | null;
  wallSurfaces?: SurfaceText[] | null;
  thread?: Array<{ replies: Array<{ id: string; translatedContent?: string | null }> }>;
}

/**
 * Put the translations from `fetchWorkerRuntimeTranslations` next to the originals (never over them),
 * so the worker view and the owner's preview read them the same way.
 */
export function applyWorkerRuntimeTranslations<T extends ApplicableData>(data: T, tr: Map<string, string>): T {
  const onObject = <O extends ObjectText>(o: O): O => ({
    ...o,
    translatedFinish: tr.get(FIN_PREFIX + o.id) || o.translatedFinish || null,
    translatedNotes: tr.get(NT_PREFIX + o.id) || o.translatedNotes || null,
  });
  return {
    ...data,
    tasks: data.tasks.map((task) => ({
      ...task,
      messages: task.messages.map((m) => ({ ...m, translatedContent: tr.get(m.id) || m.translatedContent || null })),
      instructionImages: task.instructionImages?.map((img) => ({
        ...img,
        translatedDescription: tr.get(II_PREFIX + img.id) || img.translatedDescription || null,
      })),
      room: task.room && {
        ...task.room,
        planNotes: task.room.planNotes?.map((p, i) => ({
          ...p,
          translatedText: tr.get(`${PN_PREFIX}${task.roomId}:${i}`) || p.translatedText || null,
        })),
      },
    })),
    wallNotes: data.wallNotes?.map((n) => ({ ...n, translatedText: tr.get(WN_PREFIX + n.id) || n.translatedText || null })),
    thread: data.thread?.map((entry) => ({
      ...entry,
      replies: entry.replies.map((r) => ({ ...r, translatedContent: tr.get(r.id) || r.translatedContent || null })),
    })),
    floorPlanObjects: data.floorPlanObjects?.map(onObject),
    wallObjects: data.wallObjects?.map(onObject),
    wallSurfaces: data.wallSurfaces?.map((w) => ({
      ...w,
      translatedMaterial: tr.get(WSM_PREFIX + w.wallId) || w.translatedMaterial || null,
      translatedTreatment: tr.get(WST_PREFIX + w.wallId) || w.translatedTreatment || null,
    })),
  };
}
