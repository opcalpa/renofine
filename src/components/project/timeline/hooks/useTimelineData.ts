import { useEffect, useState, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import type {
  TimelineTask,
  TimelineDependency,
  TimelineMilestone,
  TeamMember,
  Room,
} from "../types";

interface UseTimelineDataResult {
  tasks: TimelineTask[];
  allTasks: TimelineTask[];
  dependencies: TimelineDependency[];
  milestones: TimelineMilestone[];
  teamMembers: TeamMember[];
  rooms: Room[];
  projectStartDate: string | null;
  projectFinishDate: string | null;
  setProjectDates: (start: string | null, finish: string | null) => void;
  loading: boolean;
  refetch: () => void;
}

export function useTimelineData(projectId: string, filteredTaskIds?: string[] | null): UseTimelineDataResult {
  const [tasks, setTasks] = useState<TimelineTask[]>([]);
  const [allTasks, setAllTasks] = useState<TimelineTask[]>([]);
  const [dependencies, setDependencies] = useState<TimelineDependency[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [milestones, setMilestones] = useState<TimelineMilestone[]>([]);
  const [projectStartDate, setProjectStartDate] = useState<string | null>(null);
  const [projectFinishDate, setProjectFinishDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchTasks = useCallback(async () => {
    // Fetch all tasks (for unscheduled count)
    const { data: all, error: allError } = await supabase
      .from("tasks")
      .select(
        "id, title, status, priority, start_date, finish_date, progress, assigned_to_stakeholder_id, room_id"
      )
      .eq("project_id", projectId)
      .order("start_date", { ascending: true });

    if (allError) {
      console.error("Failed to fetch timeline tasks:", allError);
      return;
    }

    setAllTasks(all || []);
    setTasks(
      (all || []).filter(
        (t) => t.start_date !== null && t.finish_date !== null
      )
    );
  }, [projectId]);

  const fetchDependencies = useCallback(async () => {
    // Only fetch dependencies for tasks in this project
    const { data: projectTasks } = await supabase
      .from("tasks")
      .select("id")
      .eq("project_id", projectId);
    const taskIds = (projectTasks || []).map((t) => t.id);
    if (taskIds.length === 0) { setDependencies([]); return; }

    const { data, error } = await supabase
      .from("task_dependencies")
      .select("*")
      .in("task_id", taskIds);

    if (error) {
      console.error("Failed to fetch dependencies:", error);
      return;
    }
    setDependencies(data || []);
  }, [projectId]);

  const fetchProjectDates = useCallback(async () => {
    const { data } = await supabase
      .from("projects")
      .select("start_date, finish_goal_date")
      .eq("id", projectId)
      .single();
    if (data) {
      setProjectStartDate(data.start_date ?? null);
      setProjectFinishDate(data.finish_goal_date ?? null);
    }
  }, [projectId]);

  const fetchTeamMembers = useCallback(async () => {
    const { data: projectData } = await supabase
      .from("projects")
      .select("owner_id, profiles!projects_owner_id_fkey(id, name)")
      .eq("id", projectId)
      .single();

    const members: TeamMember[] = [];
    if (projectData?.profiles) {
      const p = projectData.profiles as unknown as {
        id: string;
        name: string;
      };
      members.push({ id: p.id, name: p.name });
    }

    const { data: shares } = await supabase
      .from("project_shares")
      .select(
        "shared_with_user_id, profiles!project_shares_shared_with_user_id_fkey(id, name)"
      )
      .eq("project_id", projectId).is("plan_link_id", null);

    if (shares) {
      const existingIds = new Set(members.map((m) => m.id));
      for (const share of shares) {
        const p = share.profiles as unknown as {
          id: string;
          name: string;
        } | null;
        if (p && !existingIds.has(p.id)) {
          existingIds.add(p.id);
          members.push({ id: p.id, name: p.name });
        }
      }
    }

    setTeamMembers(members);
  }, [projectId]);

  const fetchMilestones = useCallback(async () => {
    const { data, error } = await supabase
      .from("milestones")
      .select("id, title, date, color")
      .eq("project_id", projectId)
      .order("date");
    if (error) {
      console.error("Failed to fetch milestones:", error);
      return;
    }
    setMilestones(data || []);
  }, [projectId]);

  const fetchRooms = useCallback(async () => {
    const { data, error } = await supabase
      .from("rooms")
      .select("id, name")
      .eq("project_id", projectId)
      .order("name");

    if (error) {
      console.error("Failed to fetch rooms:", error);
      return;
    }
    setRooms(data || []);
  }, [projectId]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    await Promise.all([
      fetchTasks(),
      fetchDependencies(),
      fetchTeamMembers(),
      fetchRooms(),
      fetchMilestones(),
      fetchProjectDates(),
    ]);
    setLoading(false);
  }, [fetchTasks, fetchDependencies, fetchTeamMembers, fetchRooms, fetchMilestones, fetchProjectDates]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const setProjectDates = useCallback((start: string | null, finish: string | null) => {
    setProjectStartDate(start);
    setProjectFinishDate(finish);
  }, []);

  // Apply external filter if provided (from TasksTab shared filters)
  const filteredTasks = useMemo(() => {
    if (!filteredTaskIds) return tasks;
    const idSet = new Set(filteredTaskIds);
    return tasks.filter((t) => idSet.has(t.id));
  }, [tasks, filteredTaskIds]);

  const filteredAllTasks = useMemo(() => {
    if (!filteredTaskIds) return allTasks;
    const idSet = new Set(filteredTaskIds);
    return allTasks.filter((t) => idSet.has(t.id));
  }, [allTasks, filteredTaskIds]);

  return {
    tasks: filteredTasks,
    allTasks: filteredAllTasks,
    dependencies,
    teamMembers,
    rooms,
    milestones,
    projectStartDate,
    projectFinishDate,
    setProjectDates,
    loading,
    refetch: fetchAll,
  };
}
