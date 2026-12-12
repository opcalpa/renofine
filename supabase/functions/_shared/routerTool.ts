// The router's one tool: propose_changes, with a strict JSON schema.
//
// Shared by agent-route (Deno) and evals/run-router.mjs (Node, type stripping),
// so the eval scores the exact schema production sends. Erasable TypeScript only.
//
// Why a schema and not prompt rules: ids are enums over THIS project's tasks,
// rooms and members, so the model cannot name one that does not exist. A
// quantity is nullable, so "köp spikar" no longer borrows the prompt example's 10.
// One tool with a proposals array, not one tool per action: strict schemas are
// not guaranteed with parallel tool calls, and a single note often yields several
// proposals (room + task, progress + purchase).

export const PROPOSE_TOOL_NAME = "propose_changes";

// Above this many tasks the enum is dropped (OpenAI caps total enum size);
// normalizeProposals still turns an unknown id into "unknown".
const MAX_ENUM_TASKS = 150;

type Json = Record<string, unknown>;

interface RouterToolContext {
  rooms: { id: string; name?: string }[];
  tasks: { id: string; title?: string }[];
  members: { id: string; name?: string }[];
  userType?: string | null;
}

const str = { type: "string" };
const num = { type: "number" };
const nullable = (schema: Json): Json => ({ anyOf: [schema, { type: "null" }] });

function obj(properties: Json): Json {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}

function action(type: string, properties: Json): Json {
  return obj({ type: { type: "string", enum: [type] }, ...properties });
}

const CHANGE_FIELDS = ["status", "title", "description", "progress", "due_date", "start_date", "budget", "priority"];

export function buildProposeTool({ rooms, tasks, members, userType = null }: RouterToolContext): Json {
  const hasTasks = tasks.length > 0;
  const hasRooms = rooms.length > 0;
  const hasMembers = members.length > 0;

  const defs: Json = {};
  if (hasTasks) {
    defs.TaskId = tasks.length <= MAX_ENUM_TASKS
      ? { type: "string", enum: tasks.map((t) => t.id), description: "An id from TASKS" }
      : { type: "string", description: "An id from TASKS" };
  }
  if (hasRooms) defs.RoomId = { type: "string", enum: rooms.map((r) => r.id), description: "An id from ROOMS" };
  if (hasMembers) defs.MemberId = { type: "string", enum: members.map((m) => m.id), description: "An id from PROJECT MEMBERS" };

  const taskId = { $ref: "#/$defs/TaskId" };
  const roomIdOrNull = hasRooms ? nullable({ $ref: "#/$defs/RoomId" }) : { type: "null" };
  const date = { type: "string", description: "YYYY-MM-DD, taken from the date table" };

  const actions: Json[] = [
    action("create_room", { name: str }),
    action("create_task", {
      roomId: roomIdOrNull,
      roomName: nullable({ ...str, description: "Room name when the room does NOT exist yet" }),
      title: str,
      description: nullable(str),
    }),
    action("create_purchase", {
      roomId: roomIdOrNull,
      item: str,
      quantity: nullable({ ...num, description: "Only when the note states an amount; otherwise null" }),
      unit: nullable(str),
    }),
    action("log_time", {
      taskId: hasTasks ? nullable(taskId) : { type: "null" },
      hours: num,
      date: nullable(date),
      description: nullable(str),
    }),
  ];
  if (hasTasks) {
    actions.push(
      action("update_task", {
        taskId,
        changes: {
          type: "array",
          description: "One entry per field the note changes. value null CLEARS the field (due_date, start_date, budget).",
          items: obj({
            field: { type: "string", enum: CHANGE_FIELDS },
            value: { anyOf: [str, num, { type: "null" }] },
          }),
        },
      }),
      action("set_progress", { taskId, progress: num, status: nullable(str) }),
      action("toggle_checklist", { taskId, itemText: str, completed: nullable({ type: "boolean" }) }),
      action("create_checklist", { taskId, title: nullable(str), items: { type: "array", items: str } }),
      action("remove_checklist_item", { taskId, itemText: str }),
    );
    if (hasMembers) actions.push(action("assign_task", { taskId, assigneeProfileId: { $ref: "#/$defs/MemberId" } }));
  }
  if (!userType || userType === "contractor") {
    actions.push(
      action("open_feature", { feature: { type: "string", enum: ["new_quote", "new_invoice", "new_ata"] }, label: str }),
      action("set_default_rate", {
        field: { type: "string", enum: ["hourly_rate", "markup_percent", "material_markup_percent"] },
        value: num,
      }),
    );
  }

  // ONE note action whose target is a field. With a separate note variant per
  // target, the model filled two of them for one room instruction (room AND
  // project) in 6 of 10 runs (4 nov); ordering the variants did not fix it.
  const noteTargets = [...(hasTasks ? ["task"] : []), ...(hasRooms ? ["room"] : []), "project"];
  const noteIds: Json[] = [
    ...(hasTasks ? [{ $ref: "#/$defs/TaskId" }] : []),
    ...(hasRooms ? [{ $ref: "#/$defs/RoomId" }] : []),
    { type: "string", enum: ["project"] },
  ];
  actions.push(
    action("add_note", {
      target: { type: "string", enum: noteTargets, description: "The most specific place: the task, else the room, else the project" },
      targetId: { anyOf: noteIds, description: "The task or room id, or \"project\"" },
      text: str,
    }),
    action("unknown", {
      rawText: str,
      reason: str,
      taskTitle: nullable({ ...str, description: "When the note REPORTS work (done or under way) that no task covers: a short task name (2 to 4 words). Work the user asks for is create_task instead; when an existing task could be meant, pick it with candidateTaskIds instead. Null for small talk or questions." }),
      roomId: roomIdOrNull,
      workDone: nullable({ type: "boolean", description: "True when the note says the work is already done" }),
    }),
  );

  const proposal = obj({
    summary: str,
    confidence: num,
    action: { anyOf: actions },
    matchConfidence: nullable({ ...num, description: "For task-targeting actions: how sure taskId is the RIGHT task" }),
    candidateTaskIds: { type: "array", items: hasTasks ? taskId : str, description: "Up to 3 existing task ids that could be meant" },
  });

  const parameters: Json = { ...obj({ proposals: { type: "array", items: proposal } }) };
  if (Object.keys(defs).length) parameters.$defs = defs;

  return {
    type: "function",
    function: {
      name: PROPOSE_TOOL_NAME,
      description: "Propose the changes the user's note asks for. The user confirms each one before anything is applied.",
      strict: true,
      parameters,
    },
  };
}

// Tool arguments → the RawProposal shape normalizeProposals has always read.
// Strict mode sends every optional field as null; null means "not said", so it
// is dropped. The one place null means something is update_task.changes, where
// it is an explicit entry ({ field: "due_date", value: null } clears the date).
export function toRawProposals(args: unknown): Json[] {
  const list = (args as { proposals?: unknown })?.proposals;
  if (!Array.isArray(list)) return [];
  return list.map((p) => {
    const { action = {}, matchConfidence, ...rest } = (p ?? {}) as Json & { action?: Json };
    const clean: Json = {};
    for (const [k, v] of Object.entries(action as Json)) {
      if (v === null) continue;
      if (k === "changes" && Array.isArray(v)) clean.changes = changesToObject(v);
      else clean[k] = v;
    }
    const out: Json = { ...rest, action: clean };
    if (matchConfidence !== null && matchConfidence !== undefined) out.matchConfidence = matchConfidence;
    return out;
  });
}

function changesToObject(entries: unknown[]): Json {
  const out: Json = {};
  for (const e of entries) {
    const { field, value } = (e ?? {}) as { field?: string; value?: unknown };
    if (!field || !CHANGE_FIELDS.includes(field)) continue;
    const numeric = field === "progress" || field === "budget";
    out[field] = numeric && typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value))
      ? Number(value)
      : value;
  }
  return out;
}

// The same change is proposed once. On 5 nov gpt-4o-mini started returning an
// identical proposal twice (open_feature, set_progress) in 3 of 41 cases, every
// run, with no code change since a green gate the day before; it also repeated a
// purchase once with its room and once without. Confirming both buys the tiles
// twice, so a proposal that says nothing its sibling does not (same type, every
// field equal in the other) is dropped, and the more specific one is kept.
export function dropIdenticalProposals(proposals: Json[]): Json[] {
  const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
  const covers = (big: Json, small: Json) =>
    big.type === small.type && Object.entries(small).every(([k, v]) => k in big && same(big[k], v));
  return proposals.filter((p, i) => {
    const mine = (p.action ?? {}) as Json;
    return !proposals.some((other, j) => {
      if (j === i) return false;
      const theirs = (other.action ?? {}) as Json;
      if (!covers(theirs, mine)) return false;
      // Equal both ways: keep the first. Otherwise keep the one that says more.
      return covers(mine, theirs) ? j < i : true;
    });
  });
}

function sorted(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sorted);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v as Json).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sorted(x)]));
  }
  return v;
}

// A purchase is asked about once. On 5 nov (drift) "vi behöver köpa 12 kvm klinker till badrummet" gave
// create_purchase (klinker, 12 kvm) AND an unknown "klinker till badrummet": the user was asked about what was
// already proposed. An unknown that reports no work (no taskTitle, not done) and names the item a purchase in
// the same answer buys is that purchase again, so it is dropped. An unknown about work stays.
const PURCHASE_FILLER = new Set(["till", "från", "behöver", "måste", "köpa", "köper", "beställa", "också", "need", "buy", "order", "also", "with"]);

export function dropUnknownRepeatingAPurchase(proposals: Json[]): Json[] {
  const words = (text: unknown) => String(text ?? "").toLowerCase().match(/[\p{L}]{4,}/gu) ?? [];
  const items = proposals
    .map((p) => p.action as Json)
    .filter((a) => a?.type === "create_purchase")
    .flatMap((a) => words(a.item).map((w) => w.slice(0, 5)));
  if (!items.length) return proposals;
  return proposals.filter((p) => {
    const a = p.action as Json;
    if (a?.type !== "unknown" || a.workDone === true || (typeof a.taskTitle === "string" && a.taskTitle.trim())) return true;
    // Only when the unknown is the purchase: its item, plus at most one other word (the room). A note that
    // also says something else ("…klinker, och garaget läcker") keeps its question.
    const own = words(a.rawText).filter((w) => !PURCHASE_FILLER.has(w));
    const rest = own.filter((w) => !items.includes(w.slice(0, 5)));
    return !(own.length > rest.length && rest.length <= 1);
  });
}

// A room is created only when the note asks for it, not because a place was named in a note the model
// did not understand. Grinden 5 nov 12.29: "Jag fixade taket på garaget och dubbelgaraget" (a project
// without those rooms) gave unknown AND create_room Garage + Dubbelgarage at 0.9; with Autopilot a lone
// create_room that sure is applied untouched. A create_room whose name the same answer's unknown names
// is that unknown's place, not a room the user asked for, so it is dropped and the question stays.
export function dropRoomsTheUnknownNames(proposals: Json[]): Json[] {
  const unknownWords = proposals
    .map((p) => p.action as Json)
    .filter((a) => a?.type === "unknown")
    .flatMap((a) => String(a.rawText ?? "").toLowerCase().match(/[\p{L}]{4,}/gu) ?? []);
  if (!unknownWords.length) return proposals;
  return proposals.filter((p) => {
    const a = p.action as Json;
    // Also a task the model put in that place (13 dec, "taket på garaget": create_task with roomName Garage,
    // roomId the bathroom, 1 run of 4): the unknown already offers the task with one tap.
    const named = a?.type === "create_room" ? a.name : a?.type === "create_task" ? a.roomName : null;
    if (typeof named !== "string") return true;
    const name = named.toLowerCase().trim();
    if (name.length < 4) return true;
    const stem = name.slice(0, Math.min(5, name.length));
    return !unknownWords.some((w) => w.startsWith(stem));
  });
}

// "Förstår inte" is for work NO task covers. When the model answers unknown but
// names two or more existing tasks as candidates, the note is a choice between
// them ("klar med spacklingen i ett av rummen", 3 of 5 runs on 5 nov). Unknown
// would hide those tasks behind a "create a new task" suggestion, so the answer
// becomes the picker: 100 % on one of them, low confidence, the user chooses.
// Only for finished work; otherwise the action is unclear and only the misleading
// new-task suggestion is removed. Unknowns about work no task covers carry no
// candidates (golvvärme, köksfläkt, garage: 0 of 29), so they are untouched.
export function unknownWithCandidatesToPick(proposals: Json[], taskIds: Set<string>): Json[] {
  return proposals.map((p) => {
    const a = (p.action ?? {}) as Json;
    if (a.type !== "unknown") return p;
    const cands = Array.isArray(p.candidateTaskIds)
      ? (p.candidateTaskIds as unknown[]).filter((c): c is string => typeof c === "string" && taskIds.has(c))
      : [];
    if (cands.length < 2) return p;
    if (a.workDone === true) {
      return { ...p, matchConfidence: 0.5, candidateTaskIds: cands, action: { type: "set_progress", taskId: cands[0], progress: 100 } };
    }
    const { taskTitle: _t, roomId: _r, workDone: _w, ...rest } = a;
    return { ...p, action: rest };
  });
}

// One unsure choice is one picker. In about 1 run of 3 (11 and 12 dec, "klar med spacklingen i ett av rummen")
// gpt-4o-mini split the choice into one unsure proposal per task, each naming only its own task: the user got
// two half-pickers and could confirm both. Proposals that do the same thing (every action field equal but the
// task) to different tasks, all below the confident threshold, are one question: the first is kept, and its
// candidates become every task the others named. Confident proposals for several tasks ("målningen är klar i
// sovrummet och vardagsrummet") stay apart.
const PICK_TYPES = new Set(["set_progress", "update_task", "log_time", "toggle_checklist", "assign_task"]);
const SURE = 0.7;

export function mergeSplitPicks(proposals: Json[]): Json[] {
  const unsure = (p: Json) => typeof p.matchConfidence === "number" && p.matchConfidence < SURE;
  const shape = (a: Json) => JSON.stringify(sorted({ ...a, taskId: undefined }));
  const out: Json[] = [];
  const merged = new Set<number>();
  proposals.forEach((p, i) => {
    if (merged.has(i)) return;
    const a = (p.action ?? {}) as Json;
    if (!PICK_TYPES.has(String(a.type)) || typeof a.taskId !== "string" || !unsure(p)) { out.push(p); return; }
    const siblings = proposals
      .map((o, j) => ({ o, j }))
      .filter(({ o, j }) => {
        if (j <= i || merged.has(j) || !unsure(o)) return false;
        const b = (o.action ?? {}) as Json;
        return b.type === a.type && typeof b.taskId === "string" && b.taskId !== a.taskId && shape(b) === shape(a);
      });
    if (!siblings.length) { out.push(p); return; }
    const ids = [p, ...siblings.map((s) => s.o)].flatMap((x) => [
      String(((x.action ?? {}) as Json).taskId),
      ...(Array.isArray(x.candidateTaskIds) ? (x.candidateTaskIds as unknown[]).filter((c): c is string => typeof c === "string") : []),
    ]);
    siblings.forEach((s) => merged.add(s.j));
    out.push({ ...p, candidateTaskIds: [...new Set(ids)] });
  });
  return out;
}

// A note is saved once, on its most specific place. With the strict tool the
// model also saved a room instruction on the project in about 1 run of 4
// (11 of 40, 4 nov; the JSON-mode router 0 of 10), and prompt or schema wording
// did not stop it. So the rule is code: a project note whose words mostly
// repeat a room or task note in the same answer is dropped.
export function dropRepeatedProjectNotes(proposals: Json[]): Json[] {
  const words = (text: unknown) => new Set(String(text ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const specific = proposals
    .map((p) => p.action as Json)
    .filter((a) => a?.type === "add_note" && (a.target === "room" || a.target === "task"))
    .map((a) => words(a.text));
  if (!specific.length) return proposals;
  return proposals.filter((p) => {
    const a = p.action as Json;
    if (a?.type !== "add_note" || a.target !== "project") return true;
    const mine = words(a.text);
    return !specific.some((other) => {
      const shared = [...mine].filter((w) => other.has(w)).length;
      return shared / Math.max(1, Math.min(mine.size, other.size)) >= 0.6;
    });
  });
}
