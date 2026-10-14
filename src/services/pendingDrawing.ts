/**
 * A visitor's drawing waiting for them to sign in (Cowork F202, adress som
 * redan har ett konto).
 *
 * Their address already has an account, so the drawing cannot be attached to
 * a new one. It waits in this browser while the e-mailed sign-in link is on
 * its way; ClaimPendingDrawing copies it in the moment they are signed in.
 */

import type { FloorMapShape } from '@/components/floormap/types';
import { supabase } from '@/integrations/supabase/client';

const KEY = 'rf:pending-drawing:v1';

export function setPendingDrawing(shapes: FloorMapShape[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(shapes));
  } catch {
    // Blocked storage: the demo draft is still in the browser.
  }
}

export function takePendingDrawing(): FloorMapShape[] | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    localStorage.removeItem(KEY);
    const shapes = JSON.parse(raw) as unknown;
    return Array.isArray(shapes) && shapes.length > 0 ? (shapes as FloorMapShape[]) : null;
  } catch {
    return null;
  }
}

export function hasPendingDrawing(): boolean {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

/** A sign-in link to an address that already has an account. Never creates one. */
export async function sendSignInLink(email: string, path = '/start'): Promise<boolean> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}${path}` },
  });
  if (error) console.error('Sign-in link failed:', error.message);
  return !error;
}
