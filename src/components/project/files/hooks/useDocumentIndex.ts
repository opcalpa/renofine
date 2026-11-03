import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { ProjectFile } from "../types";

/**
 * The sweep behind "Fråga dina projektdokument" (docs/rag-projektdokument-2026-11.md § 3).
 *
 * Compares the files in storage (path + etag) with the index's bookkeeping and asks
 * index-document to read what is new or changed and to drop what is gone. No
 * storage triggers: this one comparison heals uploads, swaps, moves, deletes and
 * files from before the index existed, every time Filer opens.
 *
 * Silent by design. A failure leaves the row "failed" and the next open retries it.
 */

export type IndexStatus = "pending" | "indexed" | "failed" | "unsupported";

export interface IndexedDocument {
  file_path: string;
  file_name: string;
  etag: string;
  status: IndexStatus;
  reason: string | null;
}

export interface DocumentIndexState {
  /** Files in the project (what the count is "of"). */
  total: number;
  /** Files whose text can be asked about. */
  askable: number;
  /** Files that cannot be asked about, with the reason key (scanned_pdf, too_large, …). */
  notAskable: { name: string; path: string; reason: string }[];
  /** Files still being read right now. */
  reading: number;
  rows: IndexedDocument[];
}

const CONCURRENCY = 3;
/** The sweep never sends more than this in one open; the rest waits for the next. */
const MAX_PER_SWEEP = 60;

export function useDocumentIndex(
  projectId: string,
  files: ProjectFile[],
  options: { enabled: boolean; loading: boolean },
): DocumentIndexState & { refresh: () => Promise<void> } {
  const [rows, setRows] = useState<IndexedDocument[]>([]);
  const [reading, setReading] = useState(0);
  const sweptFingerprint = useRef<string>("");
  // The file list starts empty before its first fetch; sweeping that would read
  // as "every file was deleted". Wait until a fetch has run and finished.
  const hasLoaded = useRef(false);
  if (options.loading) hasLoaded.current = true;
  const filesLoaded = hasLoaded.current && !options.loading;

  const fetchRows = useCallback(async (): Promise<IndexedDocument[]> => {
    const { data, error } = await supabase
      .from("indexed_documents" as never)
      .select("file_path, file_name, etag, status, reason")
      .eq("project_id", projectId);
    if (error) {
      console.error("Failed to load document index:", error);
      return [];
    }
    const list = (data ?? []) as unknown as IndexedDocument[];
    setRows(list);
    return list;
  }, [projectId]);

  const sweep = useCallback(async () => {
    const current = await fetchRows();
    const byPath = new Map(current.map((r) => [r.file_path, r]));
    const present = new Set(files.map((f) => f.path));

    const toIndex = files
      .filter((f) => {
        const row = byPath.get(f.path);
        if (!row) return true;
        if (f.etag && row.etag !== f.etag) return true;
        return row.status === "failed" || row.status === "pending";
      })
      .slice(0, MAX_PER_SWEEP);
    const toRemove = current.filter((r) => !present.has(r.file_path)).map((r) => r.file_path);

    if (toRemove.length) {
      await supabase.functions.invoke("index-document", { body: { projectId, remove: toRemove } });
    }
    if (!toIndex.length) {
      if (toRemove.length) await fetchRows();
      return;
    }

    setReading(toIndex.length);
    const queue = [...toIndex];
    const worker = async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        const { error } = await supabase.functions.invoke("index-document", {
          body: { projectId, filePath: f.path },
        });
        if (error) console.error("index-document failed:", f.path, error);
        setReading((n) => Math.max(0, n - 1));
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    await fetchRows();
  }, [files, fetchRows, projectId]);

  useEffect(() => {
    if (!filesLoaded) return;
    const fingerprint = `${options.enabled}|${projectId}|${files.map((f) => `${f.path}@${f.etag ?? ""}`).join(",")}`;
    if (fingerprint === sweptFingerprint.current) return;
    sweptFingerprint.current = fingerprint;
    // Everyone who sees the files may ask; only those who may add files keep the index in step.
    if (options.enabled) sweep();
    else fetchRows();
  }, [options.enabled, filesLoaded, projectId, files, sweep, fetchRows]);

  const state = useMemo(() => {
    const byPath = new Map(rows.map((r) => [r.file_path, r]));
    let askable = 0;
    const notAskable: DocumentIndexState["notAskable"] = [];
    for (const f of files) {
      const row = byPath.get(f.path);
      if (row?.status === "indexed") askable++;
      else if (row?.status === "unsupported") notAskable.push({ name: f.name, path: f.path, reason: row.reason ?? "type_not_supported" });
      else if (row?.status === "failed") notAskable.push({ name: f.name, path: f.path, reason: "failed" });
    }
    return { total: files.length, askable, notAskable, reading, rows };
  }, [files, rows, reading]);

  return { ...state, refresh: sweep };
}
