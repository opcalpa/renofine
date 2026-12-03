/**
 * ConfirmDiff — the agentic keystone.
 *
 * Renders AgentProposals as a reviewable, selectable diff. The user confirms
 * which to apply; nothing mutates until confirm. Task-targeting proposals show
 * WHICH task they hit; when the match is uncertain (matchConfidence below
 * threshold) the row is unchecked and offers a manual re-pick among candidates.
 * `unknown` proposals are shown as questions and offer "create a task instead".
 * The user can always steer by hand: any task-targeting row can be moved to
 * any task in the project ("Annat arbete…"), and plain values (%, hours,
 * amount, names, note text) can be changed before confirming.
 *
 * See .claude/briefs/voice-capture-plan.md.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, HelpCircle, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useRenaidaStore } from "@/stores/renaidaStore";
import { ProposalValueEditor } from "./ProposalValueEditor";
import { applyValueEdit, isValueEditable, type ValueEdit } from "@/services/agent/valueEdit";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  type AgentProposal,
  type ProposalAction,
  isActionable,
  PROPOSAL_AUTOSELECT_CONFIDENCE,
  TASK_MATCH_MIN_CONFIDENCE,
} from "@/services/agent/types";
import { MATCH_STRONG } from "@/services/agent/matchPlannedMaterials";

interface ConfirmDiffProps {
  proposals: AgentProposal[];
  applying?: boolean;
  /** The project the proposals belong to; needed to list all its tasks. */
  projectId?: string;
  onConfirm: (accepted: AgentProposal[]) => void;
  onDismiss: () => void;
}

const isTaskAction = (a: ProposalAction) =>
  a.type === "update_task" || a.type === "set_progress" || a.type === "log_time" || a.type === "assign_task";

function unknownTitle(p: AgentProposal): string {
  if (p.action.type === "unknown" && p.action.rawText && !p.action.rawText.trim().startsWith("{")) {
    return p.action.rawText;
  }
  return p.summary;
}

/**
 * Concrete values a proposal will write — shown under the summary so the user
 * confirms actual dates/amounts/items, not just a sentence about them.
 * Also used by the applied-receipt bubble (Renaida.tsx) so the confirmation
 * lists WHAT was executed, not just how many changes.
 */
export function actionDetails(
  action: ProposalAction,
  t: (key: string, fallback?: string, opts?: Record<string, unknown>) => string,
  locale: string,
): string[] {
  // Year is shown whenever it isn't the current one — a 2022 receipt reading
  // "25 juni" looks current and only reveals its age after the order exists.
  const fmtDate = (d: string) => {
    const date = new Date(`${d}T12:00:00`);
    const sameYear = date.getFullYear() === new Date().getFullYear();
    return date.toLocaleDateString(locale, { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
  };
  const details: string[] = [];

  switch (action.type) {
    case "update_task": {
      const c = action.changes;
      const cleared = t("helpBot.agent.detailCleared", "tas bort");
      if (c.due_date) details.push(`${t("helpBot.agent.detailDeadline", "Deadline")}: ${fmtDate(c.due_date)}`);
      else if (c.due_date === null) details.push(`${t("helpBot.agent.detailDeadline", "Deadline")}: ${cleared}`);
      if (c.start_date) details.push(`${t("helpBot.agent.detailStart", "Start")}: ${fmtDate(c.start_date)}`);
      else if (c.start_date === null) details.push(`${t("helpBot.agent.detailStart", "Start")}: ${cleared}`);
      if (typeof c.budget === "number") details.push(`${t("helpBot.agent.detailBudget", "Budget")}: ${c.budget.toLocaleString(locale)} kr`);
      else if (c.budget === null) details.push(`${t("helpBot.agent.detailBudget", "Budget")}: ${cleared}`);
      if (c.priority) details.push(`${t("helpBot.agent.detailPriority", "Prioritet")}: ${t(`tasks.priority${c.priority.charAt(0).toUpperCase()}${c.priority.slice(1)}`, c.priority)}`);
      if (typeof c.progress === "number") details.push(`${t("helpBot.agent.detailProgress", "Framsteg")}: ${c.progress}%`);
      if (c.status) details.push(`${t("helpBot.agent.detailStatus", "Status")}: ${c.status}`);
      break;
    }
    case "set_progress":
      details.push(`${t("helpBot.agent.detailProgress", "Framsteg")}: ${action.progress}%`);
      break;
    case "create_checklist":
      details.push(action.items.join(" · "));
      break;
    case "remove_checklist_item":
      details.push(`− ${action.itemText}`);
      break;
    case "log_time":
      details.push(`${action.hours} h${action.date ? ` · ${fmtDate(action.date)}` : ""}`);
      break;
    case "assign_task":
      details.push(`${t("helpBot.agent.detailAssignee", "Tilldelas")}: ${action.assigneeName ?? ""}`);
      break;
    case "create_purchase":
      // The item string becomes the order's name — show it so the user
      // confirms the curated title, not just the summary sentence.
      details.push(`${action.item}${action.quantity ? ` · ${action.quantity}${action.unit ? ` ${action.unit}` : " st"}` : ""}`);
      break;
    case "import_purchase": {
      // A scanned document writes MONEY — every extracted number is shown
      // before Genomför so the user confirms amounts, not a sentence.
      details.push(`${action.total.toLocaleString(locale)} kr`);
      if (action.documentDate) details.push(fmtDate(action.documentDate));
      if (action.lineItems.length > 1) details.push(t("helpBot.agent.detailLines", "{{count}} rader", { count: action.lineItems.length }));
      else if (action.lineItems.length === 1) details.push(action.lineItems[0].description);
      // Reconciliation flag (loop-varv 14, friktion 3): a builder booking against
      // the receipt must see when the read line amounts don't add up to the total.
      const lineSum = action.lineItems.reduce((s, li) => s + (li.total ?? 0), 0);
      if (action.lineItems.length > 1 && lineSum > 0 && Math.abs(lineSum - action.total) > 1) {
        details.push(t("helpBot.agent.detailLineSumMismatch", "⚠️ Radbeloppen (≈{{sum}} kr) summerar inte till totalen — kontrollera raderna", {
          sum: Math.round(lineSum).toLocaleString(locale),
        }));
      }
      // ROT lowers what the user pays: show the deduction and the net to pay so
      // the card matches the order it creates (total = net). (Carl 2026-07-12)
      if (action.rotAmount) {
        details.push(`ROT: -${action.rotAmount.toLocaleString(locale)} kr`);
        details.push(t("helpBot.agent.detailToPayAfterRot", "Att betala efter ROT: {{net}} kr", {
          net: Math.max(0, action.total - action.rotAmount).toLocaleString(locale),
        }));
      }
      if (action.roomName) details.push(`${t("helpBot.agent.detailRoom", "Rum")}: ${action.roomName}`);
      if (action.documentType === "invoice") {
        if (action.invoiceNumber) details.push(`${t("helpBot.agent.detailInvoiceNo", "Fakturanr")}: ${action.invoiceNumber}`);
        if (action.dueDate) details.push(`${t("helpBot.agent.detailDue", "Förfaller")}: ${fmtDate(action.dueDate)}`);
      }
      break;
    }
    case "create_task":
      details.push(action.title);
      if (action.done) details.push(t("helpBot.agent.detailDoneAwaitingReview", "klart, väntar granskning"));
      break;
    case "add_note":
      details.push(`”${action.text.length > 90 ? action.text.slice(0, 90) + "…" : action.text}”`);
      break;
    case "open_feature":
      details.push(t("helpBot.agent.detailOpens", "Öppnar: {{label}}", { label: action.label }));
      break;
    case "set_default_rate": {
      const rateLabel =
        action.field === "hourly_rate"
          ? t("helpBot.agent.rateHourly", "Standardtimpris: {{value}} kr/h", { value: action.value })
          : action.field === "markup_percent"
            ? t("helpBot.agent.rateMarkup", "Standardpåslag arbete: {{value}} %", { value: action.value })
            : t("helpBot.agent.rateMaterialMarkup", "Standardpåslag material: {{value}} %", { value: action.value });
      details.push(rateLabel);
      break;
    }
  }
  return details;
}

const OTHER_TASK = "__other_task__";

export function ConfirmDiff({ proposals, applying = false, projectId, onConfirm, onDismiss }: ConfirmDiffProps) {
  const { t, i18n } = useTranslation();

  const lowMatch = (p: AgentProposal) =>
    isActionable(p) && isTaskAction(p.action) &&
    typeof p.matchConfidence === "number" && p.matchConfidence < TASK_MATCH_MIN_CONFIDENCE;

  const [selected, setSelected] = useState<Set<string>>(
    () =>
      new Set(
        proposals
          .filter((p) => isActionable(p) && !lowMatch(p) && p.confidence >= PROPOSAL_AUTOSELECT_CONFIDENCE)
          .map((p) => p.id),
      ),
  );
  // Per-proposal re-picked task id (manual override of the router's choice)
  const [taskOverride, setTaskOverride] = useState<Record<string, string>>({});
  // Values the user changed by hand, and which rows have their fields open.
  const [valueEdits, setValueEdits] = useState<Record<string, ValueEdit>>({});
  const [editing, setEditing] = useState<Set<string>>(new Set());
  // Rows whose task picker lists every task in the project, not only
  // Renaida's candidates. The list is fetched the first time someone asks.
  const [fullPicker, setFullPicker] = useState<Set<string>>(new Set());
  const [allTasks, setAllTasks] = useState<{ id: string; title: string }[] | null>(null);
  // Unknown proposals the user chose to turn into a new task
  const [asNewTask, setAsNewTask] = useState<Set<string>>(new Set());
  // Unknown proposals where the router named the missing task: which of its two
  // ways out the user picked (create that task, or keep the note on the room).
  const [suggestionChoice, setSuggestionChoice] = useState<Record<string, "task" | "note">>({});
  // renaida-material-receipt-match: which receipt lines the user accepts as a
  // match against a planned material (lineIndex; -1 = the bulk fallback row).
  // Strong matches start accepted; weak ones are opt-in (money → confirm first).
  const [matchAccept, setMatchAccept] = useState<Record<string, Set<number>>>(() => {
    const out: Record<string, Set<number>> = {};
    for (const p of proposals) {
      if (p.action.type !== "import_purchase") continue;
      const accepted = new Set<number>();
      p.action.lineItems.forEach((li, i) => {
        if (li.sourceMaterialId && (li.matchScore ?? 0) >= MATCH_STRONG) accepted.add(i);
      });
      if (!p.action.lineItems.length && p.action.sourceMaterialId && (p.action.matchScore ?? 0) >= MATCH_STRONG) {
        accepted.add(-1);
      }
      if (accepted.size) out[p.id] = accepted;
    }
    return out;
  });
  // Orders the user booked as ÄTA (unmatched lines → exclude_from_budget=true).
  const [ataOrders, setAtaOrders] = useState<Set<string>>(new Set());

  const importMatches = (p: AgentProposal): { lineIndex: number; lineDesc: string; name: string; score: number }[] => {
    if (p.action.type !== "import_purchase") return [];
    const rows: { lineIndex: number; lineDesc: string; name: string; score: number }[] = [];
    p.action.lineItems.forEach((li, i) => {
      if (li.sourceMaterialId) rows.push({ lineIndex: i, lineDesc: li.description, name: li.sourceMaterialName ?? "", score: li.matchScore ?? 0 });
    });
    if (!p.action.lineItems.length && p.action.sourceMaterialId) {
      rows.push({ lineIndex: -1, lineDesc: p.action.vendorName, name: p.action.sourceMaterialName ?? "", score: p.action.matchScore ?? 0 });
    }
    return rows;
  };

  const toggleMatch = (pid: string, lineIndex: number) =>
    setMatchAccept((prev) => {
      const set = new Set(prev[pid] ?? []);
      set.has(lineIndex) ? set.delete(lineIndex) : set.add(lineIndex);
      return { ...prev, [pid]: set };
    });

  const toggleAta = (pid: string) =>
    setAtaOrders((prev) => {
      const next = new Set(prev);
      next.has(pid) ? next.delete(pid) : next.add(pid);
      return next;
    });

  // Does the order still have any line NOT going to a planned material? (drives
  // whether the ÄTA toggle is relevant — a fully-matched order has no extra.)
  const hasUnmatched = (p: AgentProposal): boolean => {
    if (p.action.type !== "import_purchase") return false;
    const accepted = matchAccept[p.id] ?? new Set<number>();
    if (p.action.lineItems.length) {
      return p.action.lineItems.some((li, i) => !(li.sourceMaterialId && accepted.has(i)));
    }
    return !(p.action.sourceMaterialId && accepted.has(-1));
  };

  const actionable = proposals.filter(isActionable);
  const unknowns = proposals.filter((p) => !isActionable(p));

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const openFullPicker = async (id: string) => {
    setFullPicker((prev) => new Set(prev).add(id));
    if (allTasks) return;
    const pid = projectId ?? useRenaidaStore.getState().projectId;
    if (!pid) return setAllTasks([]);
    const { data, error } = await supabase.from("tasks").select("id, title").eq("project_id", pid).order("title");
    if (error) console.error("Failed to load tasks for the picker:", error);
    setAllTasks((data ?? []).map((r) => ({ id: r.id, title: r.title ?? "" })));
  };

  const taskTitleOf = (p: AgentProposal, taskId: string) =>
    p.candidates?.find((c) => c.id === taskId)?.title ?? allTasks?.find((c) => c.id === taskId)?.title;

  const editValues = (id: string, edit: ValueEdit) => {
    setValueEdits((prev) => ({ ...prev, [id]: edit }));
    setSelected((prev) => new Set(prev).add(id)); // changing a value implies intent to apply
  };

  const toggleEditing = (id: string) =>
    setEditing((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const pickTask = (id: string, taskId: string) => {
    if (taskId === OTHER_TASK) {
      void openFullPicker(id);
      return;
    }
    setTaskOverride((prev) => ({ ...prev, [id]: taskId }));
    setSelected((prev) => new Set(prev).add(id)); // re-picking implies intent to apply
  };

  const chooseSuggestion = (id: string, choice: "task" | "note") => {
    const same = suggestionChoice[id] === choice;
    setSuggestionChoice((prev) => {
      const next = { ...prev };
      if (same) delete next[id];
      else next[id] = choice;
      return next;
    });
    setSelected((prev) => {
      const next = new Set(prev);
      if (same) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const suggestionLabels = (p: AgentProposal) => {
    if (p.action.type !== "unknown" || !p.action.taskTitle) return null;
    const { taskTitle: title, roomName: room, workDone } = p.action;
    const taskKey = workDone ? (room ? "suggestDoneTaskInRoom" : "suggestDoneTask") : room ? "suggestTaskInRoom" : "suggestTask";
    const taskFallback = {
      suggestDoneTaskInRoom: "Lägg in ”{{title}}” i {{room}} som klart arbete",
      suggestDoneTask: "Lägg in ”{{title}}” som klart arbete",
      suggestTaskInRoom: "Skapa arbetet ”{{title}}” i {{room}}",
      suggestTask: "Skapa arbetet ”{{title}}”",
    }[taskKey];
    return {
      task: t(`helpBot.agent.${taskKey}`, taskFallback, { title, room }),
      note: room
        ? t("helpBot.agent.saveAsRoomNote", "Spara som anteckning på {{room}}", { room })
        : t("helpBot.agent.saveAsProjectNote", "Spara som anteckning på projektet"),
    };
  };

  const convertToTask = (id: string) => {
    setAsNewTask((prev) => new Set(prev).add(id));
    setSelected((prev) => new Set(prev).add(id));
  };

  const buildAccepted = (): AgentProposal[] => {
    const out: AgentProposal[] = [];
    for (const p of proposals) {
      if (!selected.has(p.id)) continue;
      if (asNewTask.has(p.id)) {
        out.push({ ...p, action: { type: "create_task", title: unknownTitle(p) } });
        continue;
      }
      const choice = suggestionChoice[p.id];
      const labels = suggestionLabels(p);
      if (choice && labels && p.action.type === "unknown" && p.action.taskTitle) {
        const { taskTitle, roomId, workDone, rawText } = p.action;
        out.push(choice === "task"
          ? { ...p, summary: labels.task, action: { type: "create_task", title: taskTitle, ...(roomId ? { roomId } : {}), done: !!workDone } }
          : { ...p, summary: labels.note, action: { type: "add_note", target: roomId ? "room" : "project", targetId: roomId ?? "project", text: rawText || p.summary } });
        continue;
      }
      let action = applyValueEdit(p.action, valueEdits[p.id]);
      let summary = p.summary;
      if (action !== p.action && JSON.stringify(action) !== JSON.stringify(p.action)) {
        summary = `${summary} (${t("helpBot.agent.editedByYou", "ändrat av dig")})`;
      }
      if (action.type === "import_purchase") {
        // Strip the match off any line the user did NOT accept, and carry the
        // ÄTA choice for the unmatched remainder.
        const accepted = matchAccept[p.id] ?? new Set<number>();
        const lineItems = action.lineItems.map((li, i) =>
          li.sourceMaterialId && !accepted.has(i)
            ? { ...li, sourceMaterialId: null, sourceMaterialName: null, taskId: null, matchScore: null }
            : li,
        );
        const bulkRejected = !action.lineItems.length && !!action.sourceMaterialId && !accepted.has(-1);
        action = {
          ...action,
          lineItems,
          bookAsAta: ataOrders.has(p.id),
          ...(bulkRejected ? { sourceMaterialId: null, sourceMaterialName: null, taskId: null, matchScore: null } : {}),
        };
        out.push({ ...p, action, summary });
        continue;
      }
      const override = taskOverride[p.id];
      if (override && isTaskAction(action)) {
        // The summary sentence embeds the router's original task pick — carry
        // the re-picked target into it so the applied receipt doesn't lie.
        const prevId = "taskId" in action ? action.taskId : undefined;
        const newTitle = taskTitleOf(p, override);
        if (newTitle && override !== prevId) summary = `${summary} → ${newTitle}`;
        action = { ...action, taskId: override } as ProposalAction;
      }
      out.push({ ...p, action, summary });
    }
    return out;
  };

  const currentTaskId = (p: AgentProposal): string | undefined => {
    if (taskOverride[p.id]) return taskOverride[p.id];
    if (isTaskAction(p.action) && "taskId" in p.action) return p.action.taskId;
    return undefined;
  };

  const selectedCount = selected.size + [...asNewTask].filter((id) => selected.has(id)).length * 0;

  return (
    <div className="rounded-lg border border-border bg-card p-3 text-sm">
      <p className="mb-2 font-medium">{t("helpBot.agent.reviewTitle")}</p>

      <ul className="space-y-2">
        {actionable.map((p) => {
          const taskAction = isTaskAction(p.action);
          const showPicker = taskAction && (p.candidates?.length ?? 0) > 0 && (lowMatch(p) || (p.candidates?.length ?? 0) > 1);
          // The summary sentence embeds the router's original task pick — when the
          // user re-picks in the dropdown, show the new target or the text lies
          const originalTaskId = taskAction && "taskId" in p.action ? p.action.taskId : undefined;
          const overriddenTitle = taskOverride[p.id] && taskOverride[p.id] !== originalTaskId
            ? taskTitleOf(p, taskOverride[p.id])
            : undefined;
          const full = fullPicker.has(p.id);
          const candidates = p.candidates ?? [];
          const others = (allTasks ?? []).filter((x) => !candidates.some((c) => c.id === x.id));
          const shownAction = applyValueEdit(p.action, valueEdits[p.id]);
          const canEdit = isValueEditable(p.action);
          const isEditing = editing.has(p.id);
          const edited = JSON.stringify(shownAction) !== JSON.stringify(p.action);
          return (
            <li key={p.id} className="flex items-start gap-2">
              <Checkbox
                id={`prop-${p.id}`}
                checked={selected.has(p.id)}
                onCheckedChange={() => toggle(p.id)}
                disabled={applying}
                className="mt-0.5 h-5 w-5 md:h-4 md:w-4"
              />
              <div className="flex-1">
                <label htmlFor={`prop-${p.id}`} className="cursor-pointer leading-snug">
                  <span>{p.summary}</span>
                  {/* What the proposal does, in everyday words (the raw action name read "add_note"; nattprov 3 nov). */}
                  <Badge variant="secondary" className="ml-2 align-middle text-[10px]">{t(`agentActions.${p.action.type}`, t("agentActions.unknown", "Förslag"))}</Badge>
                  {overriddenTitle && (
                    <span className="ml-1 text-xs font-medium text-primary">→ {overriddenTitle}</span>
                  )}
                  {edited && (
                    <span className="ml-1 text-xs font-medium text-primary">· {t("helpBot.agent.editedByYou", "ändrat av dig")}</span>
                  )}
                  {lowMatch(p) && !overriddenTitle && (
                    <span className="ml-1 text-[10px] text-amber-600">{t("helpBot.agent.uncertainMatch")}</span>
                  )}
                </label>
                {(() => {
                  if (isEditing) return null;
                  const details = actionDetails(shownAction, t, i18n.language);
                  return details.length > 0 ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">{details.join("  ·  ")}</p>
                  ) : null;
                })()}
                {p.action.type === "import_purchase" && importMatches(p).length > 0 && (
                  <div className="mt-1.5 space-y-1 rounded-md bg-muted/40 p-2">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      {t("helpBot.agent.matchPlannedTitle", "Matcha mot planerat material")}
                    </p>
                    {importMatches(p).map((m) => {
                      const on = (matchAccept[p.id] ?? new Set<number>()).has(m.lineIndex);
                      const weak = m.score < MATCH_STRONG;
                      return (
                        <label key={m.lineIndex} className="flex cursor-pointer items-start gap-2 text-xs">
                          <Checkbox
                            checked={on}
                            onCheckedChange={() => toggleMatch(p.id, m.lineIndex)}
                            disabled={applying}
                            className="mt-0.5 h-5 w-5 md:h-4 md:w-4"
                          />
                          <span className="leading-snug">
                            <span className="text-muted-foreground">{m.lineDesc}</span>
                            <span className="mx-1">→</span>
                            <span className="font-medium text-primary">{m.name}</span>
                            {weak && (
                              <span className="ml-1 text-amber-600">
                                {t("helpBot.agent.matchSuggested", "föreslagen — bekräfta")}
                              </span>
                            )}
                          </span>
                        </label>
                      );
                    })}
                    {hasUnmatched(p) && (
                      <label className="mt-1 flex cursor-pointer items-center gap-2 border-t border-border/50 pt-1.5 text-xs">
                        <Checkbox
                          checked={ataOrders.has(p.id)}
                          onCheckedChange={() => toggleAta(p.id)}
                          disabled={applying}
                          className="h-5 w-5 md:h-4 md:w-4"
                        />
                        <span>{t("helpBot.agent.bookAsAta", "Boka övriga rader som ÄTA (extra, utanför budget)")}</span>
                      </label>
                    )}
                  </div>
                )}
                {isEditing && (
                  <ProposalValueEditor action={p.action} edit={valueEdits[p.id]} disabled={applying} onChange={(e) => editValues(p.id, e)} />
                )}
                {(showPicker || (taskAction && full)) && (
                  <select
                    value={currentTaskId(p) ?? ""}
                    onChange={(e) => pickTask(p.id, e.target.value)}
                    disabled={applying}
                    data-testid="proposal-task-picker"
                    className="mt-1 block w-full rounded border border-border bg-background px-2 py-2 text-sm md:py-1 md:text-xs"
                  >
                    {full && allTasks ? (
                      <>
                        {candidates.length > 0 && (
                          <optgroup label={t("helpBot.agent.suggestedTasks", "Renaida föreslår")}>
                            {candidates.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                          </optgroup>
                        )}
                        <optgroup label={t("helpBot.agent.allTasks", "Alla arbeten i projektet")}>
                          {others.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                        </optgroup>
                      </>
                    ) : (
                      <>
                        {candidates.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                        {currentTaskId(p) && !candidates.some((c) => c.id === currentTaskId(p)) && (
                          <option value={currentTaskId(p)}>{taskTitleOf(p, currentTaskId(p)!) ?? "…"}</option>
                        )}
                        <option value={OTHER_TASK}>
                          {full ? t("helpBot.agent.loadingTasks", "Hämtar arbeten…") : t("helpBot.agent.otherTask", "Annat arbete…")}
                        </option>
                      </>
                    )}
                  </select>
                )}
                {((taskAction && !showPicker && !full) || canEdit) && (
                  <div className="mt-0.5 flex gap-3 text-[11px]">
                    {taskAction && !showPicker && !full && (
                      <button type="button" onClick={() => void openFullPicker(p.id)} disabled={applying}
                        className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                        {t("helpBot.agent.wrongTask", "Fel arbete? Välj ett annat")}
                      </button>
                    )}
                    {canEdit && (
                      <button type="button" onClick={() => toggleEditing(p.id)} disabled={applying} aria-expanded={isEditing}
                        className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                        {isEditing ? t("helpBot.agent.editValuesDone", "Klar") : t("helpBot.agent.editValues", "Ändra")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {unknowns.length > 0 && (
        <div className="mt-3 border-t border-border pt-2">
          <p className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
            <HelpCircle className="h-3.5 w-3.5" />
            {t("helpBot.agent.needsClarification")}
          </p>
          <ul className="space-y-1.5">
            {unknowns.map((p) => {
              const labels = suggestionLabels(p);
              if (labels) {
                const choice = suggestionChoice[p.id];
                const pill = (active: boolean) =>
                  `inline-flex min-w-0 items-center gap-1 rounded-full border px-2.5 py-1 text-left text-[11px] font-medium ${
                    active ? "border-primary text-primary" : "hover:bg-accent"
                  }`;
                return (
                  <li key={p.id} className="space-y-1.5 text-xs text-muted-foreground" data-testid="renaida-suggestion">
                    <span className="block">{p.summary}</span>
                    <div className="flex flex-wrap gap-1.5">
                      <button onClick={() => chooseSuggestion(p.id, "task")} disabled={applying} aria-pressed={choice === "task"} className={pill(choice === "task")}>
                        {choice === "task" ? <Check className="h-3 w-3 shrink-0" /> : <Plus className="h-3 w-3 shrink-0" />}
                        <span className="whitespace-normal">{labels.task}</span>
                      </button>
                      <button onClick={() => chooseSuggestion(p.id, "note")} disabled={applying} aria-pressed={choice === "note"} className={pill(choice === "note")}>
                        {choice === "note" && <Check className="h-3 w-3 shrink-0" />}
                        <span className="whitespace-normal">{labels.note}</span>
                      </button>
                    </div>
                  </li>
                );
              }
              return (
              <li key={p.id} className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{p.summary}</span>
                {!asNewTask.has(p.id) ? (
                  <button
                    onClick={() => convertToTask(p.id)}
                    disabled={applying}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium hover:bg-accent"
                  >
                    <Plus className="h-3 w-3" />{t("helpBot.agent.createTask")}
                  </button>
                ) : (
                  <span className="shrink-0 text-[11px] text-primary">{t("helpBot.agent.willCreateTask")}</span>
                )}
              </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" size="sm" className="h-11 px-4 md:h-9 md:px-3" onClick={onDismiss} disabled={applying}>
          {t("helpBot.agent.dismiss")}
        </Button>
        <Button
          size="sm"
          className="h-11 px-4 md:h-9 md:px-3"
          onClick={() => onConfirm(buildAccepted())}
          disabled={applying || selectedCount === 0}
        >
          <Check className="mr-1 h-3.5 w-3.5" />
          {applying ? t("helpBot.agent.applying") : t("helpBot.agent.confirm")}
        </Button>
      </div>
    </div>
  );
}
