/**
 * What a cached translation was made from. A translation is kept per row and
 * language; without this, a task description or room name edited after the
 * invite kept its old translation, and the worker read an instruction that no
 * longer held. Both the writer (translate-task-content) and the reader
 * (get-worker-data) hash the same fields the same way.
 */

import { GLOSSARY_VERSION } from "./tradeGlossary.ts";

interface ChecklistLike {
  id: string;
  items?: Array<{ id: string; title: string }> | null;
}

async function hash(parts: unknown): Promise<string> {
  // The glossary version is part of every hash: a changed word list makes the cached translations stale.
  const bytes = new TextEncoder().encode(JSON.stringify([GLOSSARY_VERSION, parts]));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The words that get translated: title, description and the checklist items' titles (not whether they are ticked). */
export function taskSourceHash(t: { title: string; description: string | null; checklists: ChecklistLike[] | null }): Promise<string> {
  return hash([t.title, t.description ?? "", (t.checklists ?? []).map((cl) => [cl.id, (cl.items ?? []).map((i) => [i.id, i.title])])]);
}

export function roomSourceHash(r: { name: string; description: string | null }): Promise<string> {
  return hash([r.name, r.description ?? ""]);
}

export function roomItemSourceHash(ri: { title: string | null; notes: string | null }): Promise<string> {
  return hash([ri.title ?? "", ri.notes ?? ""]);
}

/** One free text (a greeting, a message, a note) for the runtime cache in text_translations. */
export function textSourceHash(text: string): Promise<string> {
  return hash([text]);
}
