/**
 * Try every candidate scale in parallel workers, so the page stays alive and
 * the wait is the slowest scale rather than all of them added up. Falls back
 * to the main thread where workers are unavailable.
 *
 * Each worker holds its own copy of the drawing and the detection's working
 * memory (~750 MB at 640 000 lines). A drawing that is still that heavy after
 * the hatch is taken out runs one scale at a time: slower, but the tab lives.
 */
import { evaluateScale, type ScaleCandidate } from './scale.ts';
import type { PageLines } from './segments.ts';

/** Above this many lines, scales run one after another instead of side by side. */
export const PARALLEL_LINE_BUDGET = 50_000;

export interface ScaleRun {
  promise: Promise<ScaleCandidate[]>;
  cancel: () => void;
}

export function evaluateScales(
  lines: PageLines,
  scales: readonly number[],
  onProgress: (done: number, total: number) => void
): ScaleRun {
  const workers: Worker[] = [];
  let cancelled = false;
  const cancel = () => {
    cancelled = true;
    workers.forEach((w) => w.terminate());
  };

  const promise = (async () => {
    if (typeof Worker === 'undefined') {
      const out: ScaleCandidate[] = [];
      for (const s of scales) {
        if (cancelled) break;
        out.push(evaluateScale(lines, s));
        onProgress(out.length, scales.length);
      }
      return out;
    }
    let done = 0;
    const parallel = lines.segments.length > PARALLEL_LINE_BUDGET ? 1 : scales.length;
    const results: ScaleCandidate[] = new Array(scales.length);
    let next = 0;
    const runOne = (scale: number) =>
      new Promise<ScaleCandidate>((resolve, reject) => {
        const worker = new Worker(new URL('./scale.worker.ts', import.meta.url), { type: 'module' });
        workers.push(worker);
        worker.onmessage = (e: MessageEvent<ScaleCandidate>) => {
          worker.terminate();
          done += 1;
          onProgress(done, scales.length);
          resolve(e.data);
        };
        worker.onerror = (err) => {
          worker.terminate();
          reject(err);
        };
        worker.postMessage({ lines, scale });
      });
    const lane = async () => {
      while (!cancelled && next < scales.length) {
        const i = next++;
        results[i] = await runOne(scales[i]);
      }
    };
    await Promise.all(Array.from({ length: parallel }, lane));
    return results;
  })();

  return { promise, cancel };
}
