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

/**
 * Whether the caller owns or is shared on the project (including via an address). Not "can read it":
 * every visitor can read the public demo, and that must not let them write into it.
 */
export async function callerHasProjectAccess(caller: Caller, projectId: unknown): Promise<boolean> {
  if (typeof projectId !== "string" || !projectId) return false;
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${caller.bearer}` } },
  });
  const [owns, shared] = await Promise.all([
    sb.rpc("user_owns_project", { project_id: projectId }),
    sb.rpc("user_has_project_access", { project_id: projectId }),
  ]);
  return owns.data === true || shared.data === true;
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
