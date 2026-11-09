import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * One listing per storage folder, shared. `storage.list()` is `storage.search` in Postgres, and it was the heaviest
 * query in the database (pg_stat_statements 9 nov: 7 649 calls, ~2 925 s, the Disk IO warnings): opening a project
 * listed `projects/<id>` from several components at once, each with its own sort and limit, and Filer listed the root
 * three times per visit. Now every `list(path, options)` reads one full listing of the folder (sorted by name), and
 * sort, offset and limit are applied here, so callers keep their own options and share the trip. A listing is reused
 * for a minute; any upload, remove, move, copy or update in the bucket clears that bucket, and so does an auth change.
 * Card storage-list-disk-io-2026-11-09.
 */
type StorageApi = SupabaseClient["storage"];
type Bucket = ReturnType<StorageApi["from"]>;
type ListResult = Awaited<ReturnType<Bucket["list"]>>;
type ListOptions = Parameters<Bucket["list"]>[1];
type FileObject = NonNullable<ListResult["data"]>[number];

const FRESH_MS = 60_000;
/** Read in one go; a folder this full is listed straight from the server instead. */
const FULL = 1000;
const DEFAULT_LIMIT = 100;
const WRITES = ["upload", "update", "remove", "move", "copy", "uploadToSignedUrl"] as const;

interface Entry {
  at: number;
  trip: Promise<ListResult>;
}

const cache = new Map<string, Map<string, Entry>>();

export function clearStorageListCache(bucket?: string) {
  if (bucket) cache.delete(bucket);
  else cache.clear();
}

function sortValue(f: FileObject, column: string): string {
  const v = (f as unknown as Record<string, unknown>)[column];
  return typeof v === "string" ? v : "";
}

/** The page a caller asked for, cut from the folder's full listing. */
export function pageOf(all: FileObject[], options?: ListOptions): FileObject[] {
  const column = options?.sortBy?.column ?? "name";
  const desc = options?.sortBy?.order === "desc";
  const sorted = [...all].sort((a, b) => {
    const cmp = sortValue(a, column).localeCompare(sortValue(b, column));
    return desc ? -cmp : cmp;
  });
  const offset = options?.offset ?? 0;
  return sorted.slice(offset, offset + (options?.limit ?? DEFAULT_LIMIT));
}

export function installStorageListCache(storage: StorageApi) {
  const from = storage.from.bind(storage);

  storage.from = ((bucketId: string) => {
    const api = from(bucketId);
    const list = api.list.bind(api);

    api.list = (async (path?: string, options?: ListOptions, parameters?: Parameters<Bucket["list"]>[2]) => {
      // A search, or a page past what one full read holds, goes to the server as asked.
      if (options?.search || (options?.offset ?? 0) + (options?.limit ?? DEFAULT_LIMIT) > FULL) {
        return list(path, options, parameters);
      }
      const key = path ?? "";
      const folders = cache.get(bucketId) ?? new Map<string, Entry>();
      cache.set(bucketId, folders);
      let entry = folders.get(key);
      if (!entry || Date.now() - entry.at > FRESH_MS) {
        const trip = list(path, { limit: FULL, sortBy: { column: "name", order: "asc" } }).then((result) => {
          // Never keep a failure, and never keep a folder too full to have been read whole.
          if (result.error || (result.data?.length ?? 0) >= FULL) {
            if (folders.get(key)?.trip === trip) folders.delete(key);
          }
          return result;
        });
        entry = { at: Date.now(), trip };
        folders.set(key, entry);
      }
      const result = await entry.trip;
      if (result.error || !result.data) return result;
      if (result.data.length >= FULL) return list(path, options, parameters);
      return { data: pageOf(result.data, options), error: null } as ListResult;
    }) as Bucket["list"];

    for (const name of WRITES) {
      const write = api[name] as unknown as (...args: unknown[]) => Promise<unknown>;
      (api as unknown as Record<string, unknown>)[name] = async (...args: unknown[]) => {
        try {
          return await write.apply(api, args);
        } finally {
          clearStorageListCache(bucketId);
        }
      };
    }
    return api;
  }) as StorageApi["from"];
}
