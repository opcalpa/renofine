/**
 * In-memory registry for analyzed floor plans awaiting confirmation.
 *
 * A create_plan_sketch proposal carries only a key: the geometry (walls, rooms,
 * doors) is a large object that has no business inside a serializable action.
 * Same shape as documentCapture's attachment registry — registered when the
 * proposal is built, taken when it is applied.
 */

import type { PendingSketch } from '@/services/ingestProjectFolder';

const sketchRegistry = new Map<string, PendingSketch>();

export function registerSketch(key: string, sketch: PendingSketch): void {
  sketchRegistry.set(key, sketch);
}

/** Single-shot: taking a sketch removes it. */
export function takeSketch(key: string | undefined): PendingSketch | undefined {
  if (!key) return undefined;
  const result = sketchRegistry.get(key);
  sketchRegistry.delete(key);
  return result;
}

export function clearSketches(): void {
  sketchRegistry.clear();
}
