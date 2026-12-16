/**
 * Photos are read for someone with an account only (a reading costs). A visitor drawing without one used to watch
 * the counter climb over photos the server had refused, with no word of why (blind review 16 dec).
 */
import { supabase } from '@/integrations/supabase/client';

export class AccountNeeded extends Error {}

/** The server said no because nobody is signed in: not a failure to try again. */
export async function refusedForAccount(error: unknown): Promise<boolean> {
  if ((error as { context?: { status?: number } } | null)?.context?.status !== 401) return false;
  return !(await supabase.auth.getSession()).data.session;
}
