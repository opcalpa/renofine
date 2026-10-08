/**
 * Rasterize the first page of a PDF to an image File.
 *
 * A floor plan is a floor plan whether it arrives as a photo or as a PDF, but
 * the vision pipeline only takes images. This renders page 1 to a canvas and
 * hands back a PNG so a drawing PDF can go through the exact same
 * process-floorplan path a photographed drawing does.
 *
 * pdfjs is loaded as a lazy chunk (shared promise), and teardown goes through
 * the LOADING TASK — in pdfjs v6 the resolved document proxy has no destroy().
 */

type PdfjsModule = typeof import('pdfjs-dist');

let pdfjsPromise: Promise<PdfjsModule> | null = null;
/** pdf.js as a shared lazy chunk, worker configured. */
export async function loadPdfjs(): Promise<PdfjsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs = await import('pdfjs-dist');
      const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs;
    })();
  }
  return pdfjsPromise;
}

/**
 * Read a PDF's embedded text locally, without a model call.
 *
 * Quotes and invoices out of any business system carry real text — sending
 * them to a vision model to be told what they say is paying for something the
 * file already contains. Only scanned paper genuinely needs the model, and it
 * gives itself away by returning (almost) nothing here.
 *
 * Returns '' when there is no usable text layer, so the caller falls back.
 */
export async function extractPdfTextLocally(file: File, maxChars = 20000): Promise<string> {
  try {
    const pdfjs = await loadPdfjs();
    const buffer = await file.arrayBuffer();
    const task = pdfjs.getDocument({ data: buffer });
    try {
      const doc = await task.promise;
      const parts: string[] = [];
      let chars = 0;
      // The classifier reads the opening anyway; a 200-page appendix is cost
      // without signal.
      const pages = Math.min(doc.numPages, 10);
      for (let i = 1; i <= pages && chars < maxChars; i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        const text = content.items
          .map((item) => (typeof item === 'object' && item && 'str' in item ? String(item.str) : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (text) {
          parts.push(text);
          chars += text.length;
        }
      }
      const joined = parts.join('\n').slice(0, maxChars);
      // A handful of characters means a scan with a stray label on it, not a
      // text layer — let the model have it.
      return joined.length >= 120 ? joined : '';
    } finally {
      await task.destroy().catch(() => {});
    }
  } catch {
    return '';
  }
}

export interface PdfRasterResult {
  /** Page 1 as a PNG file, named after the source. */
  file: File;
  /** Total pages in the document — callers say out loud when they read only one. */
  pageCount: number;
  /** Which page was actually rendered, after clamping. */
  pageNumber: number;
}

/**
 * Long side, in pixels, for a drawing that a vision model will READ.
 *
 * At 1600 px an A1 sheet is ~10 mm per pixel and its walls are 1–2 px wide;
 * on 2026-10-08 the model answered that with a made-up template. 4800 px keeps
 * a 1:50 wall several pixels thick. Capped so the PNG stays far below the
 * model's 20 MB image limit and the browser's canvas limits.
 */
export const PLAN_RASTER_LONG_SIDE = 4800;
export const PLAN_RASTER_MAX_SIDE = 6000;

/** Either a target WIDTH in pixels, or a target for the page's LONG side. */
export type RasterTarget = number | { longSide: number };

/**
 * Render one page at roughly `target` pixels. Returns null when the
 * file isn't a readable PDF — callers treat rasterization as best-effort.
 *
 * `pageNumber` is 1-based and clamped to the document, so a caller that has
 * stale page count cannot render nothing.
 */
export async function rasterizePdfPage(
  file: File,
  pageNumber = 1,
  target: RasterTarget = 1600
): Promise<PdfRasterResult | null> {
  let task: ReturnType<PdfjsModule['getDocument']> | null = null;
  try {
    const pdfjs = await loadPdfjs();
    const data = new Uint8Array(await file.arrayBuffer());
    task = pdfjs.getDocument({ data });
    const doc = await task.promise;
    const pageCount = doc.numPages;
    const wanted = Math.min(Math.max(1, Math.round(pageNumber)), pageCount);

    const page = await doc.getPage(wanted);
    const base = page.getViewport({ scale: 1 });
    const scale =
      typeof target === 'number'
        ? Math.max(0.1, Math.min(4, target / base.width))
        : Math.max(
            0.1,
            Math.min(target.longSide, PLAN_RASTER_MAX_SIDE) / Math.max(base.width, base.height)
          );
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // Drawings are line art on white — a transparent ground would read as black.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvas, canvasContext: ctx, viewport }).promise;

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png')
    );
    if (!blob) return null;

    const baseName = file.name.replace(/\.pdf$/i, '');
    // Name the page when there is more than one, so a layer built from page 3
    // does not land in storage looking like page 1.
    const suffix = pageCount > 1 ? `-sida-${wanted}` : '';
    return {
      file: new File([blob], `${baseName}${suffix}.png`, { type: 'image/png' }),
      pageCount,
      pageNumber: wanted,
    };
  } catch (e) {
    console.error('rasterizePdfPage failed', e);
    return null;
  } finally {
    // v6: destroy() is on the loading task, not the document proxy.
    void task?.destroy();
  }
}

/** Page 1, the common case. Kept so the ingest path reads as it always did. */
export function rasterizePdfFirstPage(
  file: File,
  target: RasterTarget = 1600
): Promise<PdfRasterResult | null> {
  return rasterizePdfPage(file, 1, target);
}
