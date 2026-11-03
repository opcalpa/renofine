// ---------------------------------------------------------------------------
// Shared types and constants for the project files feature
// ---------------------------------------------------------------------------

export interface ProjectFile {
  id: string;
  name: string;
  path: string;
  size: number;
  type: string;
  uploaded_at: string;
  uploaded_by?: string;
  uploader_name?: string;
  folder?: string;
  thumbnail_url?: string;
  /** Storage's version stamp; changes when the file is replaced. Drives the document index sweep. */
  etag?: string;
}

export interface ProjectFolder {
  id: string;
  name: string;
  path: string;
}

export interface FileLink {
  id?: string;
  file_path: string;
  task_id: string | null;
  material_id: string | null;
  room_id: string | null;
  file_type: string;
  invoice_date?: string | null;
  invoice_amount?: number | null;
  rot_amount?: number | null;
  vendor_name?: string | null;
  ai_summary?: string | null;
  task_name?: string;
  material_name?: string;
  room_name?: string;
}

export interface NamedEntity {
  id: string;
  name: string;
}

export type FileSortKey =
  | "name"
  | "category"
  | "task"
  | "purchase"
  | "room"
  | "vendor"
  | "invoiceDate"
  | "invoiceAmount"
  | "rotAmount"
  | "summary"
  | "type"
  | "size"
  | "uploaded";

export type FileColKey =
  | "category"
  | "task"
  | "purchase"
  | "room"
  | "vendor"
  | "invoiceDate"
  | "invoiceAmount"
  | "rotAmount"
  | "summary"
  | "size"
  | "uploaded"
  | "type";

export type FilesViewMode = "folder" | "flat";

export const ALL_FILE_COLS: FileColKey[] = [
  "category",
  "task",
  "purchase",
  "room",
  "vendor",
  "invoiceDate",
  "invoiceAmount",
  "rotAmount",
  "summary",
  "size",
  "uploaded",
  "type",
];

/**
 * Name, amount and date by default (Filer + Granska plan, 2026-10-07). The
 * link columns showed a dash on almost every row — 132 rows of "–" under
 * Kategori, Arbete and Inköp. They are one click away in the column picker,
 * and a saved choice in the browser still wins.
 */
export const DEFAULT_HIDDEN_COLS: FileColKey[] = [
  "category",
  "task",
  "purchase",
  "size",
  "type",
  "room",
  "invoiceDate",
  "rotAmount",
  "vendor",
  "summary",
];

export const IMAGE_EXTS = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "heic",
  "svg",
  "bmp",
]);

export const isImageFile = (name: string) =>
  IMAGE_EXTS.has(name.split(".").pop()?.toLowerCase() || "");

/** Map DB file_type to Swedish display label */
export const FILE_TYPE_LABELS: Record<string, string> = {
  quote: "Offert",
  invoice: "Faktura",
  receipt: "Kvitto",
  delivery_note: "Följesedel",
  contract: "Kontrakt",
  inspection_report: "Besiktningsprotokoll",
  certificate: "Intyg",
  permit: "Tillstånd",
  floor_plan: "Ritning",
  specification: "Specifikation",
  product_image: "Bild",
};

/** The label back to the DB key; "" or an unknown label is `other`. */
export function fileTypeForLabel(label: string): string {
  const hit = Object.entries(FILE_TYPE_LABELS).find(([, l]) => l === label);
  return hit ? hit[0] : "other";
}

/** Folders a file sits in before anyone has said what it is. */
export function isLooseFolder(folder: string | undefined): boolean {
  const f = (folder ?? "").replace(/^\/+/, "").toLowerCase();
  return f === "" || f === "uppladdade filer" || f === "uploads";
}
