/**
 * Read one PDF page's line work and text in the browser, for the vector import.
 *
 * Same extraction the eval harness runs in Node (extractPageLines), fed by the
 * app's lazily loaded pdf.js. Nothing is rasterized and nothing leaves the
 * device: a guest's local file works exactly like a stored one.
 */

import type { TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api';
import { loadPdfjs } from '@/lib/pdfRaster';
import { extractPageLines, type PageLines } from './segments.ts';
import { removeHatching, type HatchArea, type HatchGrid, type HatchRegion } from './hatch.ts';
import { joinRuns, type RoomLabel, type TextRun } from './labels.ts';

export interface VectorPage {
  /** The line work with the hatching taken out: what the plan detection reads. */
  lines: PageLines;
  /** Where the hatching was (floor patterns), for the floor layer later. */
  hatch: HatchRegion[];
  /** The hatch by kind (carpet, herringbone, tiles, stone, tone), for the floor layer. */
  floor: { areas: HatchArea[]; grid: HatchGrid };
  labels: RoomLabel[];
  pageCount: number;
  pageNumber: number;
}

const isTextItem = (item: TextItem | TextMarkedContent): item is TextItem => 'str' in item;

/** pdf.js takes ownership of the buffer it is given; always hand it a copy. */
const copy = (bytes: Uint8Array) => bytes.slice();

export async function countPdfPages(bytes: Uint8Array): Promise<number> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: copy(bytes) });
  try {
    return (await task.promise).numPages;
  } catch {
    return 0;
  } finally {
    void task.destroy();
  }
}

export async function readVectorPage(bytes: Uint8Array, pageNumber = 1): Promise<VectorPage | null> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: copy(bytes) });
  try {
    const doc = await task.promise;
    const wanted = Math.min(Math.max(1, Math.round(pageNumber)), doc.numPages);
    const layerNames: Record<string, string> = {};
    const oc = await doc.getOptionalContentConfig();
    for (const [id, group] of oc) {
      const name = (group as { name?: unknown } | null)?.name;
      if (typeof name === 'string') layerNames[String(id)] = name;
    }
    const page = await doc.getPage(wanted);
    const viewport = page.getViewport({ scale: 1 });
    const operatorList = await page.getOperatorList();
    const drawn = extractPageLines(pdfjs.OPS as unknown as Record<string, number>, operatorList, viewport, layerNames);
    // A flooring sheet's hatch is 99 % of its lines; read as walls it froze the tab.
    const { lines, regions, areas, grid } = removeHatching(drawn);
    const content = await page.getTextContent();
    const runs: TextRun[] = content.items.filter(isTextItem).map((item) => {
      // Text space → the same y-down page space the lines are in.
      const m = pdfjs.Util.transform(viewport.transform, item.transform);
      return { str: item.str, x: m[4], y: m[5], width: item.width, height: item.height };
    });
    return { lines, hatch: regions, floor: { areas, grid }, labels: joinRuns(runs), pageCount: doc.numPages, pageNumber: wanted };
  } catch (error) {
    console.error('readVectorPage failed', error);
    return null;
  } finally {
    void task.destroy();
  }
}
