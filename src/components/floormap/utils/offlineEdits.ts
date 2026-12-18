/**
 * What was drawn without a connection, kept until it is in the database.
 *
 * A save without a connection used to answer "saved, syncs when you are back", and nothing ever synced: the next load
 * with a connection wrote the database's copy over the local one. Now the plan is marked as waiting, together with
 * what the database held when the connection went, so the next load can put the two together shape by shape: what was
 * changed here wins, what was only changed there is kept, and something removed on one side stays removed unless the
 * other side changed it.
 */
import type { FloorMapShape } from '../types';

const KEY = (planId: string) => `floormap_waiting_${planId}`;

/** id → signature of each shape as the database held it when the connection went. */
export type OfflineBase = Record<string, string>;

export function readOfflineBase(planId: string): OfflineBase | null {
  try {
    const data = localStorage.getItem(KEY(planId));
    return data ? (JSON.parse(data) as OfflineBase) : null;
  } catch {
    return null;
  }
}

/** Mark the plan as waiting. The first mark of an outage stands: later ones would call local edits "the database". */
export function markOfflineBase(planId: string, base: OfflineBase): void {
  try {
    if (localStorage.getItem(KEY(planId)) === null) localStorage.setItem(KEY(planId), JSON.stringify(base));
  } catch (error) {
    console.error('Failed to mark the plan as waiting for a connection:', error);
  }
}

export function clearOfflineBase(planId: string): void {
  try {
    localStorage.removeItem(KEY(planId));
  } catch {
    // Nothing to clear.
  }
}

/**
 * The local copy laid over the database's, three ways against what the database held when the connection went.
 * `sign` gives a shape's signature (the same one the base was written with).
 */
export function mergeOfflineEdits(
  local: FloorMapShape[],
  database: FloorMapShape[],
  base: OfflineBase,
  sign: (shape: FloorMapShape) => string
): FloorMapShape[] {
  const inDatabase = new Map(database.map((s) => [s.id, s]));
  const localIds = new Set(local.map((s) => s.id));
  const merged: FloorMapShape[] = [];
  for (const shape of local) {
    const was = base[shape.id];
    const theirs = inDatabase.get(shape.id);
    const changedHere = was === undefined || was !== sign(shape);
    if (changedHere) merged.push(shape);
    // Untouched here: the database's word stands, also when that word is "removed".
    else if (theirs) merged.push(theirs);
  }
  for (const shape of database) {
    if (localIds.has(shape.id)) continue;
    const was = base[shape.id];
    // New there since the connection went, or removed here but changed there since: it stays.
    if (was === undefined || was !== sign(shape)) merged.push(shape);
  }
  return merged;
}
