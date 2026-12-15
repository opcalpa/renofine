/**
 * useProjectReminders — Computes "grundfunktions" reminders for a project.
 *
 * These are core app actions most users should complete to get full value.
 * Used by both the Overview reminder section and Renaida's greeting.
 */

import { useMemo, useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface ProjectReminder {
  id: string;
  titleKey: string;
  bodyKey: string;
  severity: "warning" | "info";  // warning = orange, info = blue
  actionTarget?: string;         // navigation target: "tasks", "settings", "budget", etc.
  actionKey?: string;            // i18n key for action button
}

interface ProjectReminderContext {
  projectId: string;
  taskCount: number;
  completionPct: number;
  hasBudget: boolean;
  budgetPct: number;
  hasStartDate: boolean;
  hasFinishDate: boolean;
  hasTeam: boolean;
  isPlanning: boolean;
  isHomeowner: boolean;
  propertyDesignation?: string | null;
  rotPersonnummer?: string | null;
  showTaxDeduction?: boolean;
}

function computeReminders(
  ctx: ProjectReminderContext,
  roomCount: number | null,
  unlinkedTaskCount: number | null
): ProjectReminder[] {
  const reminders: ProjectReminder[] = [];

  // No tasks created
  if (ctx.taskCount === 0) {
    reminders.push({
      id: "no_tasks",
      titleKey: "reminders.noTasks.title",
      bodyKey: "reminders.noTasks.body",
      severity: "info",
      actionTarget: "tasks",
      actionKey: "reminders.noTasks.action",
    });
  }

  // No rooms created (but has tasks)
  if (ctx.taskCount > 0 && roomCount === 0) {
    reminders.push({
      id: "no_rooms",
      titleKey: "reminders.noRooms.title",
      bodyKey: "reminders.noRooms.body",
      severity: "info",
      actionTarget: "floormap",
      actionKey: "reminders.noRooms.action",
    });
  }

  // Tasks and rooms exist but not linked
  if (ctx.taskCount > 0 && !!roomCount && !!unlinkedTaskCount) {
    reminders.push({
      id: "unlinked_tasks",
      titleKey: "reminders.unlinkedTasks.title",
      bodyKey: "reminders.unlinkedTasks.body",
      severity: "info",
      actionTarget: "tasks",
      actionKey: "reminders.unlinkedTasks.action",
    });
  }

  // No finish date
  if (!ctx.hasFinishDate && ctx.taskCount > 0) {
    reminders.push({
      id: "no_deadline",
      titleKey: "reminders.noDeadline.title",
      bodyKey: "reminders.noDeadline.body",
      severity: "warning",
      actionTarget: "settings",
      actionKey: "reminders.noDeadline.action",
    });
  }

  // No start date
  if (!ctx.hasStartDate && ctx.taskCount > 0) {
    reminders.push({
      id: "no_start_date",
      titleKey: "reminders.noStartDate.title",
      bodyKey: "reminders.noStartDate.body",
      severity: "info",
      actionTarget: "settings",
      actionKey: "reminders.noStartDate.action",
    });
  }

  // ROT: missing personnummer (active phase, homeowner, Swedish market only)
  if (ctx.showTaxDeduction !== false && !ctx.isPlanning && ctx.isHomeowner && !ctx.rotPersonnummer) {
    reminders.push({
      id: "rot_personnummer",
      titleKey: "reminders.rotPersonnummer.title",
      bodyKey: "reminders.rotPersonnummer.body",
      severity: "warning",
    });
  }

  // ROT: missing property designation (active phase, Swedish market only)
  if (ctx.showTaxDeduction !== false && !ctx.isPlanning && !ctx.propertyDesignation) {
    reminders.push({
      id: "rot_property",
      titleKey: "reminders.rotProperty.title",
      bodyKey: "reminders.rotProperty.body",
      severity: "warning",
      actionTarget: "settings",
      actionKey: "reminders.rotProperty.action",
    });
  }

  // No budget set (active phase)
  if (!ctx.isPlanning && !ctx.hasBudget && ctx.taskCount > 0) {
    reminders.push({
      id: "no_budget",
      titleKey: "reminders.noBudget.title",
      bodyKey: "reminders.noBudget.body",
      severity: "info",
      actionTarget: "budget",
      actionKey: "reminders.noBudget.action",
    });
  }

  // Budget over 100%
  if (ctx.hasBudget && ctx.budgetPct > 100) {
    reminders.push({
      id: "budget_over",
      titleKey: "reminders.budgetOver.title",
      bodyKey: "reminders.budgetOver.body",
      severity: "warning",
      actionTarget: "budget",
      actionKey: "reminders.budgetOver.action",
    });
  }

  return reminders;
}

const DISMISSED_KEY_PREFIX = "renofine_dismissed_reminders_";

function loadDismissed(projectId: string): Set<string> {
  try {
    // Try project-specific key first, fall back to old global key
    const raw = localStorage.getItem(DISMISSED_KEY_PREFIX + projectId)
      || localStorage.getItem("renofine_dismissed_reminders");
    if (raw) return new Set(JSON.parse(raw));
  } catch { /* ignore */ }
  return new Set();
}

function saveDismissed(projectId: string, ids: Set<string>) {
  try {
    localStorage.setItem(DISMISSED_KEY_PREFIX + projectId, JSON.stringify([...ids]));
  } catch { /* ignore */ }
}

/** @param ctx null until the project's own numbers are loaded: a count of 0 here means there are none. */
export function useProjectReminders(ctx: ProjectReminderContext | null) {
  const projectId = ctx?.projectId || "";
  const [dismissed, setDismissed] = useState<Set<string>>(() => loadDismissed(projectId));
  // Null = the read failed: the reminders that need the number stay silent instead of claiming zero.
  const [counts, setCounts] = useState<{ projectId: string; rooms: number | null; unlinked: number | null } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Reload dismissed when project changes
  useEffect(() => {
    if (projectId) setDismissed(loadDismissed(projectId));
  }, [projectId]);

  // Fetch room count and unlinked task count — refetches on refreshKey
  useEffect(() => {
    if (!ctx) return;
    let cancelled = false;
    const fetchCounts = async () => {
      const [roomRes, taskRes] = await Promise.all([
        supabase
          .from("rooms")
          .select("id", { count: "exact", head: true })
          .eq("project_id", ctx.projectId),
        supabase
          .from("tasks")
          .select("id, room_id, room_ids")
          .eq("project_id", ctx.projectId),
      ]);
      if (cancelled) return;
      if (roomRes.error) console.error("Failed to count rooms for reminders:", roomRes.error);
      if (taskRes.error) console.error("Failed to load tasks for reminders:", taskRes.error);
      const unlinked = (taskRes.data ?? []).filter(t => {
        const hasRoomId = !!t.room_id;
        const hasRoomIds = Array.isArray(t.room_ids) && t.room_ids.length > 0;
        return !hasRoomId && !hasRoomIds;
      }).length;
      setCounts({
        projectId: ctx.projectId,
        rooms: roomRes.error ? null : roomRes.count ?? 0,
        unlinked: taskRes.error ? null : unlinked,
      });
    };
    fetchCounts();
    return () => {
      cancelled = true;
    };
  }, [ctx?.projectId, ctx?.taskCount, refreshKey]);

  const allReminders = useMemo(() => {
    // Nothing is said before the counts are read, so a slow load never says "no rooms".
    if (!ctx || counts?.projectId !== ctx.projectId) return [];
    return computeReminders(ctx, counts.rooms, counts.unlinked);
  }, [ctx, counts]);

  const reminders = useMemo(
    () => allReminders.filter(r => !dismissed.has(r.id)),
    [allReminders, dismissed]
  );

  const dismissReminder = (id: string) => {
    setDismissed(prev => {
      const next = new Set(prev);
      next.add(id);
      saveDismissed(projectId, next);
      return next;
    });
  };

  const dismissAll = () => {
    setDismissed(prev => {
      const next = new Set(prev);
      for (const r of allReminders) next.add(r.id);
      saveDismissed(projectId, next);
      return next;
    });
  };

  /** Call after actions that might resolve reminders (e.g. linking tasks to rooms) */
  const refresh = () => setRefreshKey(k => k + 1);

  return { reminders, dismissReminder, dismissAll, refresh, totalCount: allReminders.length };
}
