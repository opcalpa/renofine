import { supabase as centralSupabase } from "@/lib/supabaseClient";
import { clearStorageListCache, installStorageListCache } from "@/lib/storageListCache";

/**
 * One trip for "who is signed in". supabase-js runs every auth.getUser() under one lock and asks the server
 * each time, so a project page's ~10 components asking at once queued up for about a second before the first
 * data request left (measured live 4 nov, kortet "Öppna projektet ger 4 sekunder tom sida"). Calls in flight
 * share one request, and the answer is reused for a short while; any sign-in, sign-out or user change clears
 * it. The server still checks the token on every data request (RLS), so this only saves the round trips.
 */
type GetUser = typeof centralSupabase.auth.getUser;
type GetUserResult = Awaited<ReturnType<GetUser>>;

const FRESH_MS = 30_000;
const askServer: GetUser = centralSupabase.auth.getUser.bind(centralSupabase.auth);
let inFlight: Promise<GetUserResult> | null = null;
let answer: { at: number; value: GetUserResult } | null = null;
// Bumped on every auth change, so a reply that set out before a sign-out is never kept after it.
let generation = 0;

centralSupabase.auth.getUser = ((jwt?: string) => {
  if (jwt) return askServer(jwt);
  if (answer && Date.now() - answer.at < FRESH_MS) return Promise.resolve(answer.value);
  if (!inFlight) {
    const asked = generation;
    const trip: Promise<GetUserResult> = askServer()
      .then((result) => {
        if (asked === generation) answer = result.error || !result.data.user ? null : { at: Date.now(), value: result };
        return result;
      })
      .finally(() => {
        if (inFlight === trip) inFlight = null;
      });
    inFlight = trip;
  }
  return inFlight;
}) as GetUser;

centralSupabase.auth.onAuthStateChange((event) => {
  if (event === "INITIAL_SESSION") return;
  answer = null;
  inFlight = null;
  generation += 1;
  clearStorageListCache();
});

// One storage listing per folder, shared by every component that asks (storageListCache.ts).
installStorageListCache(centralSupabase.storage);

export const supabase = centralSupabase;
