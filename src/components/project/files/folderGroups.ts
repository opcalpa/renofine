import { DOCUMENT_TYPE_CATALOG } from "@/services/smartUploadService";
import type { ProjectFile } from "./types";

/**
 * How the Files list is grouped: one group per folder, the person's own
 * folders first, the app's own storage last.
 *
 * The app writes into storage on its own — room photos, task attachments,
 * workers' receipts, inspiration — and those folders used to sit between
 * Fakturor and Kvitton under names like `attachments/room`. Nobody filed
 * anything there and nobody knows what they are. They are not hidden (every
 * file must stay reachable) but they get a readable name and their own section.
 */

export interface FolderGroup {
  /** Folder path relative to the project, no leading slash; "" = no folder. */
  path: string;
  /** i18n key + Swedish fallback for the group's name. */
  labelKey: string | null;
  fallback: string;
  isApp: boolean;
  files: ProjectFile[];
}

/** Top-level folders the app writes to; the person never files into these. */
const APP_FOLDERS = new Set([
  "attachments",
  "receipts",
  "inspiration",
  "before-after",
  "comment-images",
  "dm-images",
  "external-quotes",
  "quote-imports",
  "quotes",
  "underlag",
  "kvitton",
  "worker-instructions",
  "floor-plans",
  "uploads",
  "room-items",
]);

/** Readable names for the app's folders. Anything not listed keeps its name. */
const APP_LABELS: Record<string, { key: string; fallback: string }> = {
  "attachments/room": { key: "files.groups.roomPhotos", fallback: "Rumsbilder" },
  "attachments/task": { key: "files.groups.taskAttachments", fallback: "Arbetsbilagor" },
  "attachments/material": { key: "files.groups.purchaseAttachments", fallback: "Inköpsbilagor" },
  "attachments/project": { key: "files.groups.projectAttachments", fallback: "Projektbilagor" },
  attachments: { key: "files.groups.attachments", fallback: "Bilagor" },
  "receipts/worker": { key: "files.groups.workerReceipts", fallback: "Hantverkarnas kvitton" },
  receipts: { key: "files.groups.workerReceipts", fallback: "Hantverkarnas kvitton" },
  inspiration: { key: "files.groups.inspiration", fallback: "Inspiration" },
  "before-after": { key: "files.groups.beforeAfter", fallback: "Före och efter" },
  "comment-images": { key: "files.groups.commentImages", fallback: "Bilder i kommentarer" },
  "dm-images": { key: "files.groups.messageImages", fallback: "Bilder i meddelanden" },
  "external-quotes": { key: "files.groups.externalQuotes", fallback: "Inkomna offerter" },
  "quote-imports": { key: "files.groups.quoteImports", fallback: "Importerade offerter" },
  quotes: { key: "files.groups.quotes", fallback: "Offertunderlag" },
  underlag: { key: "files.groups.purchaseDocs", fallback: "Inköpsunderlag" },
  kvitton: { key: "files.groups.capturedReceipts", fallback: "Fotade kvitton" },
  "worker-instructions": { key: "files.groups.workerInstructions", fallback: "Arbetsinstruktioner" },
  "floor-plans": { key: "files.groups.floorPlans", fallback: "Planritningar" },
  uploads: { key: "files.groups.uploads", fallback: "Uppladdningar" },
  "room-items": { key: "files.groups.roomItemImages", fallback: "Bilder på rumsobjekt" },
};

/** The person's typed folders, in the order the document catalog lists them. */
const CATALOG_ORDER = DOCUMENT_TYPE_CATALOG.map((d) => d.folder.replace(/^\//, "")).filter(Boolean);

export function isAppFolder(path: string): boolean {
  return APP_FOLDERS.has(path.split("/")[0]);
}

/** The invoice folder opens by default — it is what people come here for. */
export const DEFAULT_OPEN_GROUP = "Fakturor";

function rank(path: string): number {
  const i = CATALOG_ORDER.indexOf(path.split("/")[0]);
  return i === -1 ? CATALOG_ORDER.length : i;
}

/**
 * Group files by the folder they sit in. `extraFolders` are folders known to
 * exist with nothing listed in them yet (a freshly created one), so they still
 * show as a group to drop files into.
 */
export function groupFilesByFolder(files: ProjectFile[], extraFolders: string[] = []): FolderGroup[] {
  const byPath = new Map<string, ProjectFile[]>();
  for (const f of files) {
    const path = !f.folder || f.folder === "/" ? "" : f.folder.replace(/^\/+/, "");
    const list = byPath.get(path);
    if (list) list.push(f);
    else byPath.set(path, [f]);
  }
  // A folder that only holds folders is not empty — its files show under the
  // subfolders' own groups, so it gets no group of its own.
  const filePaths = [...byPath.keys()];
  for (const folder of extraFolders) {
    const path = folder.replace(/^\/+/, "");
    if (!path || byPath.has(path) || filePaths.some((p) => p.startsWith(`${path}/`))) continue;
    byPath.set(path, []);
  }

  const groups: FolderGroup[] = [...byPath.entries()].map(([path, list]) => {
    const app = isAppFolder(path);
    const label = app ? APP_LABELS[path] ?? APP_LABELS[path.split("/")[0]] : undefined;
    return {
      path,
      labelKey: path === "" ? "files.groups.noFolder" : label?.key ?? null,
      fallback: path === "" ? "Utan mapp" : label?.fallback ?? path.replace(/\//g, " / "),
      isApp: app,
      files: list,
    };
  });

  return groups.sort((a, b) => {
    if (a.isApp !== b.isApp) return a.isApp ? 1 : -1;
    if ((a.path === "") !== (b.path === "")) return a.path === "" ? 1 : -1;
    const r = rank(a.path) - rank(b.path);
    if (r !== 0) return r;
    return a.path.localeCompare(b.path, "sv");
  });
}

/** Most of the group is pictures: show it as a grid of thumbnails, not rows. */
export function isImageGroup(group: FolderGroup): boolean {
  if (group.files.length === 0) return false;
  const images = group.files.filter((f) => f.type.startsWith("image/")).length;
  return images / group.files.length >= 0.6;
}
