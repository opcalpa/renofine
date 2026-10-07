import { uploadToCategoryFolder } from "@/services/smartUploadService";
import { peekAttachment } from "./documentCapture";
import type { AgentProposal } from "./types";

export interface ReceiptArchiveResult {
  proposals: AgentProposal[];
  /** source file name → where it landed, for the review's file rows. */
  archived: Map<string, string>;
  failed: number;
}

/**
 * File every receipt and invoice photo the moment it is read.
 *
 * A receipt that became a purchase used to have no copy anywhere but the
 * reading browser until Genomför. Reopened on another device the review had
 * no images; a cleared IndexedDB lost them outright (the 3 sep batch: 47
 * photos, 77 575 kr, gone). Now the photo sits in Kvitton/Fakturor from the
 * start and the purchase carries its path; Genomför moves it to its final name.
 *
 * A failed upload keeps the in-memory copy, exactly as before — archiving is
 * a second home for the bytes, never their only one.
 */
export async function archiveReceiptAttachments(
  projectId: string,
  proposals: AgentProposal[],
  fallbackFolder: string,
  onProgress?: (done: number, total: number, fileName: string) => void,
): Promise<ReceiptArchiveResult> {
  const archived = new Map<string, string>();
  const todo = proposals.filter(
    (p) => p.action.type === "import_purchase" && !p.action.storagePath && peekAttachment(p.action.attachmentKey),
  );
  let done = 0;
  let failed = 0;
  const paths = new Map<string, string>();
  await Promise.all(
    todo.map(async (p) => {
      if (p.action.type !== "import_purchase") return;
      const file = peekAttachment(p.action.attachmentKey) as File;
      const path = await uploadToCategoryFolder(projectId, file, p.action.documentType, fallbackFolder);
      done += 1;
      onProgress?.(done, todo.length, file.name);
      if (!path) {
        failed += 1;
        return;
      }
      paths.set(p.id, path);
      archived.set(p.action.sourceFileName ?? file.name, path);
    }),
  );

  return {
    proposals: proposals.map((p) =>
      p.action.type === "import_purchase" && paths.has(p.id)
        ? { ...p, action: { ...p.action, storagePath: paths.get(p.id) } }
        : p,
    ),
    archived,
    failed,
  };
}
