const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export type WorkerPhotoCategory = "progress" | "completed";

export interface UploadWorkerPhotoArgs {
  token: string;
  file: Blob;
  taskId?: string;
  roomId?: string;
  category?: WorkerPhotoCategory;
  /** Optional worker-reported progress 0-100; applied to the task(s) server-side. */
  progress?: number;
}

export interface UploadWorkerPhotoResult {
  photo: { id: string; url: string; caption: string | null };
}

export async function uploadWorkerPhoto({
  token,
  file,
  taskId,
  roomId,
  category,
  progress,
}: UploadWorkerPhotoArgs): Promise<UploadWorkerPhotoResult> {
  const formData = new FormData();
  formData.append("token", token);
  if (taskId) formData.append("taskId", taskId);
  if (roomId) formData.append("roomId", roomId);
  if (category) formData.append("category", category);
  if (progress != null) formData.append("progress", String(progress));
  const filename =
    "name" in file && typeof (file as File).name === "string"
      ? (file as File).name
      : `worker-${Date.now()}.jpg`;
  formData.append("file", file, filename);

  const res = await fetch(`${SUPABASE_URL}/functions/v1/worker-upload-photo`, {
    method: "POST",
    body: formData,
    headers: { Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
  });
  if (!res.ok) throw new Error(`worker-upload-photo: ${res.status}`);
  return res.json();
}

export async function compressImage(
  file: File,
  maxSize = 1200,
  quality = 0.8,
): Promise<Blob> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const canvas = document.createElement("canvas");
      let { width, height } = img;
      if (width > maxSize || height > maxSize) {
        const ratio = Math.min(maxSize / width, maxSize / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => resolve(blob || file), "image/jpeg", quality);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

/**
 * "Markera klart + foto" as a report: the same road as everything else said
 * from site, so it gets a receipt, an Undo and the worker's own words instead
 * of the old English system line. The photo is the proof; the report is the
 * hand-off (status → awaiting_review, previous status remembered for Undo).
 */
export async function reportTaskDone(token: string, taskId: string, photo: Blob): Promise<string | null> {
  const fd = new FormData();
  fd.append("token", token);
  fd.append("taskId", taskId);
  fd.append("done", "true");
  fd.append("photo", photo, `done-${Date.now()}.jpg`);
  const res = await fetch(`${SUPABASE_URL}/functions/v1/worker-send-report`, {
    method: "POST",
    body: fd,
    headers: { Authorization: `Bearer ${SUPABASE_ANON_KEY}`, apikey: SUPABASE_ANON_KEY },
  });
  if (!res.ok) throw new Error(`worker-send-report: ${res.status}`);
  const data = await res.json();
  return typeof data?.reportId === "string" ? data.reportId : null;
}

/** Take a report back. Returns the server's reason when it is too late. */
export async function retractWorkerReport(token: string, reportId: string): Promise<string | null> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/worker-retract-report`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      apikey: SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ token, reportId }),
  });
  if (res.ok) return null;
  const data = await res.json().catch(() => null);
  return typeof data?.error === "string" ? data.error : "error";
}
