/**
 * One scale tried off the main thread. evaluateScale runs the whole plan
 * detection, 6–24 s per scale on an architect's A1 sheet (measured 14 Oct on
 * Jossi's layout): on the main thread the tab froze for over a minute.
 */
import { evaluateScale } from './scale.ts';
import type { PageLines } from './segments.ts';

self.onmessage = (e: MessageEvent<{ lines: PageLines; scale: number }>) => {
  self.postMessage(evaluateScale(e.data.lines, e.data.scale));
};
