/**
 * Who is calling an edge function, checked with the auth server rather than
 * read out of the JWT. On a `verify_jwt = false` function the token's claims
 * may be forged; on a `verify_jwt = true` one the anon key itself passes. So a
 * function that spends a model call, sends mail or writes storage asks here.
 * (granskning 2026-10-20, SEC-02..04)
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

export interface Caller {
  userId: string;
  isAnonymous: boolean;
  bearer: string;
}

function bearerOf(req: Request): string {
  return (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
}

/** The signed-in caller, or null for no token, the anon key, or a forged/expired token. */
export async function verifiedCaller(req: Request): Promise<Caller | null> {
  const bearer = bearerOf(req);
  if (!bearer || bearer === SUPABASE_ANON_KEY) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${bearer}`, apikey: SUPABASE_ANON_KEY },
    });
    if (!res.ok) return null;
    const user = await res.json();
    if (!user?.id) return null;
    return { userId: user.id, isAnonymous: user.is_anonymous === true, bearer };
  } catch {
    return null;
  }
}

/** A worker link that is neither revoked nor expired, or null. */
export async function validWorkerToken(token: unknown): Promise<{ id: string; project_id: string } | null> {
  if (typeof token !== "string" || token.length < 16) return null;
  const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data } = await sb
    .from("worker_access_tokens")
    .select("id, project_id, expires_at")
    .eq("token", token)
    .is("revoked_at", null)
    .maybeSingle();
  if (!data) return null;
  if (data.expires_at && new Date(data.expires_at) < new Date()) return null;
  return { id: data.id, project_id: data.project_id };
}

/** The share columns a member's rights are read from. */
export interface MemberShare {
  can_create_purchase_requests: boolean | null;
  role_type: string | null;
}

/**
 * The profile's share on the project that makes them a member, or null. A row that came from a plan link
 * (`plan_link_id` set: redeem_plan_link gives "look at the drawing" and nothing else) is never one, so
 * a visitor through /r/<kod> can not write into the project or read more than the drawing through an
 * edge function (granskning 15 dec).
 */
export async function memberShareOf(profileId: string, projectId: string): Promise<MemberShare | null> {
  const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data, error } = await sb
    .from("project_shares")
    .select("can_create_purchase_requests, role_type")
    .eq("project_id", projectId)
    .eq("shared_with_user_id", profileId)
    .is("plan_link_id", null)
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("project_shares lookup failed:", error.message);
    return null;
  }
  return (data as MemberShare | null) ?? null;
}

/**
 * Whether the caller owns or is a member of the project (a share, or an address they belong to). Not "can
 * read it": every visitor can read the public demo, and that must not let them write into it. A share
 * from a plan link does not count: it only lets them look at the drawing.
 */
export async function callerHasProjectAccess(caller: Caller, projectId: unknown): Promise<boolean> {
  if (typeof projectId !== "string" || !projectId) return false;
  const asCaller = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${caller.bearer}` } },
  });
  const owns = await asCaller.rpc("user_owns_project", { project_id: projectId });
  if (owns.data === true) return true;

  const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data: profile } = await sb.from("profiles").select("id").eq("user_id", caller.userId).maybeSingle();
  if (!profile?.id) return false;
  const { data: shares, error } = await sb
    .from("project_shares")
    .select("plan_link_id")
    .eq("project_id", projectId)
    .eq("shared_with_user_id", profile.id);
  if (error) {
    console.error("project_shares lookup failed:", error.message);
    return false;
  }
  const rows = (shares ?? []) as { plan_link_id: string | null }[];
  if (rows.some((r) => r.plan_link_id === null)) return true;
  if (rows.length === 0) {
    // No share at all: an address membership is the only way in, and user_has_project_access says so.
    const shared = await asCaller.rpc("user_has_project_access", { project_id: projectId });
    return shared.data === true;
  }
  // Only a plan link's share: user_has_project_access would count it, so ask about the address alone.
  const viaAddress = await asCaller.rpc("user_property_access_on_project", {
    p_project_id: projectId,
    p_min_role: "viewer",
  });
  return viaAddress.data === true;
}

/** Whether the caller owns the project (or co-owns it): may send mail on its behalf. */
export async function callerOwnsProject(caller: Caller, projectId: unknown): Promise<boolean> {
  if (typeof projectId !== "string" || !projectId) return false;
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${caller.bearer}` } },
  });
  const { data, error } = await sb.rpc("user_owns_project", { project_id: projectId });
  return !error && data === true;
}
