import { supabase } from "@/integrations/supabase/client";

/**
 * Moving things in project storage without orphaning what points at them.
 *
 * A storage key is referenced from three tables: the file's metadata rows
 * (`task_file_links`), a purchase's receipt (`purchase_orders`) and room/task
 * photos (`photos.url`, a URL with the key inside). A move that only renames
 * the object leaves all three pointing at nothing.
 */

const BUCKET = "project-files";
const PLACEHOLDER = ".emptyFolderPlaceholder";

/** Move one object and rewrite every reference to it. Returns the error, if any. */
export async function relocateFile(
  projectId: string,
  fromPath: string,
  toPath: string,
): Promise<string | null> {
  if (fromPath === toPath) return null;
  const { error } = await supabase.storage.from(BUCKET).move(fromPath, toPath);
  if (error) return error.message;

  // A placeholder is storage bookkeeping; nothing references it.
  if (fromPath.endsWith(`/${PLACEHOLDER}`)) return null;

  await supabase
    .from("task_file_links")
    .update({ file_path: toPath })
    .eq("file_path", fromPath)
    .eq("project_id", projectId);
  await supabase
    .from("purchase_orders")
    .update({ receipt_file_path: toPath })
    .eq("receipt_file_path", fromPath)
    .eq("project_id", projectId);
  const { data: photos } = await supabase.from("photos").select("id, url").like("url", `%/${fromPath}`);
  if (photos?.length) {
    await Promise.all(
      photos.map((p) => supabase.from("photos").update({ url: p.url.replace(fromPath, toPath) }).eq("id", p.id)),
    );
  }
  return null;
}

/** Every object key under a folder, placeholders included. */
async function listKeys(prefix: string): Promise<string[] | null> {
  const { data, error } = await supabase.storage.from(BUCKET).list(prefix, { limit: 1000 });
  if (error || !data) return null;
  const keys: string[] = [];
  for (const item of data) {
    const key = `${prefix}/${item.name}`;
    // Objects carry metadata; a "folder" in a listing is only a prefix.
    if (item.metadata) keys.push(key);
    else {
      const nested = await listKeys(key);
      if (!nested) return null;
      keys.push(...nested);
    }
  }
  return keys;
}

/** `folder` relative to the project, no leading slash. */
const folderKey = (projectId: string, folder: string) =>
  folder ? `projects/${projectId}/${folder}` : `projects/${projectId}`;

export interface FolderMoveResult {
  moved: number;
  failed: string[];
}

/**
 * Rename or move a folder: every object under it moves, one at a time, with
 * its references. Storage has no folder rename. A partial failure leaves the
 * failed files where they were and names them; nothing is deleted.
 */
export async function relocateFolder(
  projectId: string,
  fromFolder: string,
  toFolder: string,
): Promise<FolderMoveResult | { error: string }> {
  if (fromFolder === toFolder) return { moved: 0, failed: [] };
  if (toFolder.startsWith(`${fromFolder}/`)) return { error: "into-itself" };

  const target = folderKey(projectId, toFolder);
  const existing = await listKeys(target);
  if (existing?.length) return { error: "exists" };

  const source = folderKey(projectId, fromFolder);
  const keys = await listKeys(source);
  if (!keys) return { error: "list" };

  const failed: string[] = [];
  let moved = 0;
  for (const key of keys) {
    const err = await relocateFile(projectId, key, `${target}${key.slice(source.length)}`);
    if (err) failed.push(key.split("/").pop() ?? key);
    else if (!key.endsWith(`/${PLACEHOLDER}`)) moved++;
  }
  return { moved, failed };
}

/**
 * Remove a folder that holds no files. Refuses when anything but placeholders
 * is inside — deleting a folder must never delete a document by accident.
 */
export async function removeEmptyFolder(projectId: string, folder: string): Promise<"ok" | "not-empty" | "failed"> {
  const keys = await listKeys(folderKey(projectId, folder));
  if (!keys) return "failed";
  if (keys.some((k) => !k.endsWith(`/${PLACEHOLDER}`))) return "not-empty";
  if (keys.length === 0) return "ok";
  const { error } = await supabase.storage.from(BUCKET).remove(keys);
  return error ? "failed" : "ok";
}

/**
 * A folder name a person typed, made safe as one storage path segment.
 * Storage refuses any key outside ASCII ("InvalidKey") — "Kvittolåda" could
 * never be created — so å/ä/ö fold to a/a/o and anything else unsafe goes.
 */
export function cleanFolderName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[/\\]+/g, "-")
    .replace(/[^A-Za-z0-9 ._()-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");
}
