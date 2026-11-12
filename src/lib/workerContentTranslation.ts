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
/** A name on the drawing (a room's, an object's): `nm:<the name>`, one translation wherever it stands. */
export const NM_PREFIX = "nm:";
export const WST_PREFIX = "wst:";

interface PlanNoteText { text: string; translatedText?: string | null }
interface ObjectText { id: string; title?: string; finish?: string | null; notes?: string | null; translatedFinish?: string | null; translatedNotes?: string | null }
interface SurfaceText { wallId: string; material: string | null; treatment: string | null; translatedMaterial?: string | null; translatedTreatment?: string | null }

interface NamedRoom { name?: string | null }
interface NamedNote { place?: string | null }
interface NamedFinish { otherRoomName: string | null }
interface NamedRow { shape_type: string; shape_data: Record<string, unknown> | null }

interface TranslatableData {
  welcomeMessage?: string | null;
  tasks: Array<{
    instructionImages?: Array<{ id: string; description: string }>;
    roomId?: string | null;
    room?: ({ planNotes?: (PlanNoteText & NamedNote)[] } & NamedRoom) | null;
  }>;
  floorPlan?: Array<{ name: string | null }> | null;
  planRows?: NamedRow[] | null;
  wallFinishes?: NamedFinish[] | null;
  wallNotes?: Array<{ id: string; text?: string | null }> | null;
  floorPlanObjects?: ObjectText[] | null;
  wallObjects?: ObjectText[] | null;
  wallSurfaces?: SurfaceText[] | null;
  thread?: Array<{ id: string; content: string; isMine?: boolean; replies: Array<{ id: string; content: string; isWorker: boolean }> }>;
}

/**
 * True when the language warrants runtime translation. Only Swedish is the source: the firm writes in
 * Swedish, so a worker who picks English needs it translated like any other language (nattprov 3 nov).
 */
export function needsRuntimeTranslation(lang: string | null | undefined): boolean {
  return !!lang && lang !== "sv";
}


/** An object's catalog id ("electrical_outlet") is worded by the app's own i18n, not translated as text. */
const isCatalogId = (name: string) => /^[a-z0-9]+(_[a-z0-9]+)+$/.test(name);

/** The names a worker reads on the drawing and in the lists: rooms and objects, each once. */
function namesOnTheDrawing(data: TranslatableData): string[] {
  const names = new Set<string>();
  const add = (name: unknown) => {
    if (typeof name === "string" && name.trim() && !isCatalogId(name.trim())) names.add(name.trim());
  };
  for (const shape of data.floorPlan ?? []) add(shape.name);
  for (const row of data.planRows ?? []) {
    if (row.shape_type === "room" || row.shape_type === "freehand" || row.shape_type === "symbol") add(row.shape_data?.name);
  }
  for (const task of data.tasks) {
    add(task.room?.name);
    task.room?.planNotes?.forEach((p) => add(p.place));
  }
  for (const f of data.wallFinishes ?? []) add(f.otherRoomName);
  for (const o of [...(data.floorPlanObjects ?? []), ...(data.wallObjects ?? [])]) add(o.title);
  return [...names];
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
    for (const img of task.instructionImages ?? []) {
      if (img.description?.trim()) items.push({ id: II_PREFIX + img.id, content: img.description });
    }
  }
  for (const entry of data.thread ?? []) {
    // The builder's own lines; the worker's are already in his language.
    if (entry.isMine === false && entry.content && !entry.content.startsWith("🎤")) {
      items.push({ id: entry.id, content: entry.content });
    }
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
  for (const name of namesOnTheDrawing(data)) items.push({ id: NM_PREFIX + name, content: name });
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
    instructionImages?: Array<{ id: string; translatedDescription?: string | null }>;
    roomId?: string | null;
    room?: ({ planNotes?: (PlanNoteText & NamedNote)[] } & NamedRoom) | null;
  }>;
  floorPlan?: Array<{ name: string | null }> | null;
  planRows?: NamedRow[] | null;
  wallFinishes?: NamedFinish[] | null;
  wallNotes?: Array<{ id: string; translatedText?: string | null }> | null;
  floorPlanObjects?: ObjectText[] | null;
  wallObjects?: ObjectText[] | null;
  wallSurfaces?: SurfaceText[] | null;
  thread?: Array<{ id: string; translatedContent?: string | null; replies: Array<{ id: string; translatedContent?: string | null }> }>;
}

/**
 * Put the translations from `fetchWorkerRuntimeTranslations` next to the originals (never over them),
 * so the worker view and the owner's preview read them the same way.
 */
export function applyWorkerRuntimeTranslations<T extends ApplicableData>(data: T, tr: Map<string, string>): T {
  // A name is a label, not an instruction: it is shown in the worker's language in its place.
  const named = <V extends string | null | undefined>(name: V): V =>
    (typeof name === "string" && tr.get(NM_PREFIX + name.trim())) as V || name;
  const onObject = <O extends ObjectText>(o: O): O => ({
    ...o,
    ...(o.title !== undefined ? { title: named(o.title) } : {}),
    translatedFinish: tr.get(FIN_PREFIX + o.id) || o.translatedFinish || null,
    translatedNotes: tr.get(NT_PREFIX + o.id) || o.translatedNotes || null,
  });
  return {
    ...data,
    tasks: data.tasks.map((task) => ({
      ...task,
      instructionImages: task.instructionImages?.map((img) => ({
        ...img,
        translatedDescription: tr.get(II_PREFIX + img.id) || img.translatedDescription || null,
      })),
      room: task.room && {
        ...task.room,
        ...(task.room.name !== undefined ? { name: named(task.room.name) } : {}),
        planNotes: task.room.planNotes?.map((p, i) => ({
          ...p,
          ...(p.place !== undefined ? { place: named(p.place) } : {}),
          translatedText: tr.get(`${PN_PREFIX}${task.roomId}:${i}`) || p.translatedText || null,
        })),
      },
    })),
    wallNotes: data.wallNotes?.map((n) => ({ ...n, translatedText: tr.get(WN_PREFIX + n.id) || n.translatedText || null })),
    thread: data.thread?.map((entry) => ({
      ...entry,
      translatedContent: tr.get(entry.id) || entry.translatedContent || null,
      replies: entry.replies.map((r) => ({ ...r, translatedContent: tr.get(r.id) || r.translatedContent || null })),
    })),
    floorPlan: data.floorPlan?.map((shape) => ({ ...shape, name: named(shape.name) })),
    planRows: data.planRows?.map((row) => {
      const name = row.shape_data?.name;
      const translated = typeof name === "string" ? named(name) : name;
      return translated === name ? row : { ...row, shape_data: { ...row.shape_data, name: translated } };
    }),
    wallFinishes: data.wallFinishes?.map((f) => ({ ...f, otherRoomName: named(f.otherRoomName) })),
    floorPlanObjects: data.floorPlanObjects?.map(onObject),
    wallObjects: data.wallObjects?.map(onObject),
    wallSurfaces: data.wallSurfaces?.map((w) => ({
      ...w,
      translatedMaterial: tr.get(WSM_PREFIX + w.wallId) || w.translatedMaterial || null,
      translatedTreatment: tr.get(WST_PREFIX + w.wallId) || w.translatedTreatment || null,
    })),
  };
}
