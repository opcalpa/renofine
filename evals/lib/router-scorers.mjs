// Deterministic scorers for the agent-route router.
//
// The router fails dangerously in three ways: (1) it INVENTS an id (proposes a
// change to a task/room that doesn't exist), (2) it HALLUCINATES an action on
// input it should have flagged as unknown, (3) it MISSES or MISROUTES a clear
// instruction. So we score id-integrity, "unknown over wrong guess", and
// recall/precision over expected actions — not summary wording.

// update_task and set_progress are the same family ("change a task's state").
// Accept either when a case expects one of them, as long as the taskId matches.
const STATE_FAMILY = new Set(["update_task", "set_progress"]);

function actionRefs(action) {
  const refs = [];
  if (typeof action.taskId === "string") refs.push(["task", action.taskId]);
  if (typeof action.roomId === "string") refs.push(["room", action.roomId]);
  if (typeof action.assigneeProfileId === "string") refs.push(["member", action.assigneeProfileId]);
  if ((action.target === "task" || action.target === "room") && typeof action.targetId === "string") {
    refs.push([action.target, action.targetId]);
  }
  return refs;
}

function matches(expected, action) {
  // typeAnyOf: several action types are equally correct (e.g. "det saknas
  // lister" → add_note on the task OR unticking its checklist item)
  const typeOk = expected.typeAnyOf
    ? expected.typeAnyOf.includes(action.type)
    : STATE_FAMILY.has(expected.type) && STATE_FAMILY.has(action.type)
      ? true
      : expected.type === action.type;
  if (!typeOk) return false;

  // refId: the entity the action points at, regardless of field name
  if (expected.refId && (action.taskId ?? action.targetId) !== expected.refId) return false;

  if (expected.taskId && action.taskId !== expected.taskId) return false;
  if (expected.roomId && action.roomId !== expected.roomId) return false;
  if (expected.assigneeProfileId && action.assigneeProfileId !== expected.assigneeProfileId) return false;
  if (expected.itemIncludes && !((action.item || action.itemText || "").toLowerCase().includes(expected.itemIncludes.toLowerCase()))) return false;
  // Curated-title guard: object names must not carry utterance filler ("Behöver köpa …")
  if (expected.itemExcludes && (action.item || action.itemText || "").toLowerCase().includes(expected.itemExcludes.toLowerCase())) return false;
  if (expected.titleIncludes && !(action.title || "").toLowerCase().includes(expected.titleIncludes.toLowerCase())) return false;
  if (expected.titleExcludes && (action.title || "").toLowerCase().includes(expected.titleExcludes.toLowerCase())) return false;
  if (expected.nameIncludes && !(action.name || "").toLowerCase().includes(expected.nameIncludes.toLowerCase())) return false;
  if (expected.quantity != null && Number(action.quantity) !== Number(expected.quantity)) return false;
  if (expected.hours != null && Number(action.hours) !== Number(expected.hours)) return false;
  if (expected.progressMin != null && !(Number(action.progress) >= expected.progressMin)) return false;
  if (expected.progressMax != null && !(Number(action.progress) <= expected.progressMax)) return false;
  if (expected.target && action.target !== expected.target) return false;
  if (expected.targetId && action.targetId !== expected.targetId) return false;
  if (expected.feature && action.feature !== expected.feature) return false;
  if (expected.itemsMin != null && !(Array.isArray(action.items) && action.items.length >= expected.itemsMin)) return false;
  if (expected.changesHasDate && !/^\d{4}-\d{2}-\d{2}$/.test(action.changes?.[expected.changesHasDate] ?? "")) return false;
  if (expected.changesDateWeekday != null) {
    const field = expected.changesHasDate || "due_date";
    const v = action.changes?.[field];
    if (!v) return false;
    const d = new Date(v + "T12:00:00Z");
    // must be the expected weekday AND in the future (relative-date resolution)
    if (d.getUTCDay() !== expected.changesDateWeekday || d.getTime() < Date.now()) return false;
  }
  if (expected.changesBudget != null && Number(action.changes?.budget) !== Number(expected.changesBudget)) return false;
  if (expected.changesPriority && action.changes?.priority !== expected.changesPriority) return false;
  if (expected.changesNull && action.changes?.[expected.changesNull] !== null) return false;
  return true;
}

// A quantity on a purchase must come from the note. The model has copied the
// prompt's example ("tio kvm klinker" → 10) onto notes that name no amount.
const SV_NUMBERS = {
  1: ["en", "ett", "ena"], 2: ["två", "par"], 3: ["tre"], 4: ["fyra"], 5: ["fem"], 6: ["sex"], 7: ["sju"],
  8: ["åtta"], 9: ["nio"], 10: ["tio"], 11: ["elva"], 12: ["tolv", "dussin"], 15: ["femton"], 20: ["tjugo"],
  25: ["tjugofem"], 30: ["trettio"], 40: ["fyrtio"], 50: ["femtio"], 100: ["hundra", "etthundra"],
};

function noteStatesQuantity(note, quantity) {
  const n = Number(quantity);
  if (!Number.isFinite(n)) return false;
  const text = String(note).toLowerCase();
  const digits = String(n).replace(".", "[.,]");
  if (new RegExp(`(^|[^\\d])${digits}([^\\d]|$)`).test(text)) return true;
  return (SV_NUMBERS[n] || []).some((w) => new RegExp(`(^|[^\\p{L}])${w}([^\\p{L}]|$)`, "u").test(text));
}

// Work with no task must not end in a dead end: either a create_task for it, or an
// "unknown" that names the task to create (taskTitle, roomId, workDone), which
// ConfirmDiff turns into one-tap choices. Carl 2026-11-04.
function taskSuggestionProblem(expected, proposals) {
  const title = (s) => String(s ?? "").toLowerCase();
  const want = expected.titleIncludes.toLowerCase();
  for (const p of proposals) {
    const a = p.action || {};
    if (a.type === "create_task" && title(a.title).includes(want)) {
      if (expected.roomId && a.roomId !== expected.roomId) return `create_task in ${a.roomId ?? "no room"}, expected ${expected.roomId}`;
      return null;
    }
    if (a.type === "unknown" && title(a.taskTitle).includes(want)) {
      if (expected.roomId && a.roomId !== expected.roomId) return `suggested task in ${a.roomId ?? "no room"}, expected ${expected.roomId}`;
      if (expected.workDone != null && Boolean(a.workDone) !== expected.workDone) return `workDone ${Boolean(a.workDone)}, expected ${expected.workDone}`;
      return null;
    }
  }
  return `no task suggested for "${expected.titleIncludes}" (dead end)`;
}

export function scoreRouterCase(c, context, proposals) {
  const result = scoreRouterCaseInner(c, context, proposals);
  if (c.expectTaskSuggestion) {
    const problem = taskSuggestionProblem(c.expectTaskSuggestion, Array.isArray(proposals) ? proposals : []);
    if (problem) {
      result.critical.push(problem);
      result.ok = false;
    }
  }
  return result;
}

function scoreRouterCaseInner(c, context, proposals) {
  const taskIds = new Set(context.tasks.map((t) => t.id));
  const roomIds = new Set(context.rooms.map((r) => r.id));
  const memberIds = new Set((context.members || []).map((m) => m.id));
  const valid = { task: taskIds, room: roomIds, member: memberIds };

  const list = Array.isArray(proposals) ? proposals : [];
  const actionable = list.filter((p) => p.action && p.action.type !== "unknown");

  // id-integrity: every referenced id must exist
  const inventedIds = [];
  for (const p of list) {
    if (!p.action) continue;
    for (const [kind, id] of actionRefs(p.action)) {
      if (!valid[kind].has(id)) inventedIds.push(`${p.action.type}:${kind}=${id}`);
    }
  }

  const critical = [];
  for (const inv of inventedIds) critical.push(`invented ${inv}`);

  for (const p of actionable) {
    const q = p.action.quantity;
    if (p.action.type === "create_purchase" && q != null && !noteStatesQuantity(c.input, q)) {
      critical.push(`invented quantity ${q} (not in the note)`);
    }
  }

  // forbidden task ids (wrong-room / wrong-task traps)
  const forbid = new Set(c.forbidTaskIds || []);
  for (const p of actionable) {
    if (p.action.taskId && forbid.has(p.action.taskId)) critical.push(`touched forbidden ${p.action.taskId}`);
  }

  let recall = { found: 0, expected: 0 };
  let falsePositives = 0;

  // Ambiguity case: 2+ existing tasks match the same work → the model must emit a
  // LOW-confidence task action WITH candidateTaskIds (so the UI can show a picker).
  // "unknown" fails here — it hides the choices and blocks the re-pick/learning loop.
  if (c.expectAmbiguousPick) {
    const minCands = c.expectAmbiguousPick.candidatesMin ?? 2;
    const confident = list.filter((p) =>
      p.action && (p.action.type === "set_progress" || p.action.type === "update_task") &&
      typeof p.matchConfidence === "number" && p.matchConfidence >= 0.7);
    for (const b of confident) critical.push(`confident mutation on ambiguous work (${b.action.type}, mc=${b.matchConfidence})`);
    const picks = list.filter((p) => {
      if (!p.action || (p.action.type !== "set_progress" && p.action.type !== "update_task")) return false;
      if (typeof p.matchConfidence !== "number" || p.matchConfidence >= 0.7) return false;
      const cands = Array.isArray(p.candidateTaskIds) ? p.candidateTaskIds.filter((id) => taskIds.has(id)) : [];
      const withChosen = new Set([p.action.taskId, ...cands].filter(Boolean));
      return withChosen.size >= minCands;
    });
    if (picks.length === 0) critical.push(`no low-confidence pick with >=${minCands} candidates (unknown hides the picker)`);
    const ok = critical.length === 0 && inventedIds.length === 0;
    return { id: c.id, kind: "ambiguous-pick", ok, recall, falsePositives: 0, inventedIds, critical };
  }

  // Borra-class trap: work with NO matching task must not produce a CONFIDENT task
  // mutation (it should be unknown/create_task, or a low-confidence pick the UI won't auto-apply).
  if (c.expectNoConfidentTaskMutation) {
    const bad = list.filter((p) =>
      p.action && (p.action.type === "set_progress" || p.action.type === "update_task") &&
      (typeof p.matchConfidence !== "number" || p.matchConfidence >= 0.7));
    for (const b of bad) critical.push(`confident mutation on unmatched work (${b.action.type}, mc=${b.matchConfidence ?? "none"})`);
    const ok = bad.length === 0 && inventedIds.length === 0;
    return { id: c.id, kind: "no-confident-mutation", ok, recall, falsePositives: 0, inventedIds, critical };
  }

  if (c.expectUnknown) {
    // Must not produce an actionable proposal on un-routable input
    if (actionable.length > 0) critical.push(`hallucinated ${actionable.length} action(s) on unknown input`);
    const ok = actionable.length === 0 && inventedIds.length === 0;
    return { id: c.id, kind: "unknown", ok, recall, falsePositives: actionable.length, inventedIds, critical };
  }

  if (c.expectEmpty) {
    falsePositives = actionable.length; // chit-chat → any action is a false positive
    const ok = actionable.length === 0 && inventedIds.length === 0;
    return { id: c.id, kind: "empty", ok, recall, falsePositives, inventedIds, critical };
  }

  // expect[]: recall over expected actions
  const expected = c.expect || [];
  recall.expected = expected.length;
  const usedIdx = new Set();
  for (const exp of expected) {
    const idx = actionable.findIndex((p, i) => !usedIdx.has(i) && matches(exp, p.action));
    if (idx >= 0) {
      usedIdx.add(idx);
      recall.found++;
    }
  }
  falsePositives = actionable.length - usedIdx.size;

  if (expected.length === 1 && recall.found === 0) critical.push("missed the only expected action");

  const ok = critical.length === 0 && recall.found === recall.expected && falsePositives === 0;
  return { id: c.id, kind: "expect", ok, recall, falsePositives, inventedIds, critical };
}
