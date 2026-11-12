import { supabase } from "@/integrations/supabase/client";

/**
 * The job a drawing is sent as when the project has no tasks yet (kilen 11 nov): one task without a room,
 * which the worker's link reads as the whole job, with the whole plan and every instruction on it.
 * Creating it is the sender's click on "Skicka", never a step they must know about.
 */
export async function createWholeJobTask(
  projectId: string,
  title: string,
  description?: string,
  /** False for a work order the customer need not see (a photo sent from the site). */
  shownToCustomer = true,
): Promise<{ id: string; title: string }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, default_hourly_rate")
    .eq("user_id", user.id)
    .single();
  if (profileError || !profile) throw profileError ?? new Error("Profile not found");

  const { data, error } = await supabase
    .from("tasks")
    .insert({
      project_id: projectId,
      title,
      ...(description ? { description } : {}),
      ...(shownToCustomer ? {} : { shown_to_customer: false }),
      status: "to_do",
      priority: "medium",
      created_by_user_id: profile.id,
      hourly_rate: profile.default_hourly_rate ?? null,
    })
    .select("id, title")
    .single();
  if (error || !data) throw error ?? new Error("Task not created");
  return data;
}
