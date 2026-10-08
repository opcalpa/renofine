/**
 * Trace a background layer that is already on the canvas.
 *
 * The existing AI import asks you to upload a picture, draw a calibration line
 * on it, and then drops a whole floor plan into a BRAND NEW plan, saved to the
 * database before you have seen it. Two things are wrong with that for a hand
 * sketch: the scale is guessed again from scratch, and undoing means deleting a
 * plan.
 *
 * This path assumes the drawing is already a layer (see UnderlayPicker) and,
 * crucially, that its scale has already been set (see CalibrateTool). Then the
 * pixel→millimetre ratio is not a guess at all — it falls straight out of the
 * layer's own geometry. A traced wall can be compared against a real measurement
 * instead of merely looking plausible.
 *
 * The result comes back SPLIT INTO STAGES so the caller can apply one kind of
 * thing at a time and ask before continuing. A hand sketch is the low-confidence
 * case; it must never arrive as one sweep you then have to clean up after.
 */

import { getFileUrl } from '@/lib/fileUrl';
import { analyzeFloorPlan, floorPlanResultToShapes } from '@/services/aiVisionService';
import { worldToMm } from '@/components/floormap/editor/core/units';
import { effectiveImageSize } from '@/components/floormap/editor/render/imageSize';
import { PLAN_RASTER_MAX_SIDE } from '@/lib/pdfRaster';
import {
  checkPlanPlausibility,
  polygonAreaMM2,
  type PlausibilityReason,
} from '@/lib/planPlausibility';
import type { FloorMapShape, ImageCoordinates, PolygonCoordinates } from '@/components/floormap/types';

export type TraceStageId = 'rooms' | 'walls' | 'details';

export interface TraceStage {
  id: TraceStageId;
  shapes: FloorMapShape[];
}

export interface TraceResult {
  stages: TraceStage[];
  /** True when the layer has no recorded calibration — see CalibrateTool. */
  scaleWasGuessed: boolean;
  /**
   * Set when the answer failed the plausibility check (a template, the sheet
   * frame as a room…). The stages are then EMPTY: nothing is offered.
   */
  rejected: PlausibilityReason[] | null;
  /** Shared by everything this run places, so "Ange ett mått" can find it. */
  traceId: string;
}

/**
 * Has this layer been given a real scale?
 *
 * Only an explicit act records one: calibrating against a known length,
 * typing the layer's width, or a vector import that sized the page from its
 * own drawing scale. A start width proves nothing — an upload, an import and
 * a hand-placed layer each start at a different, equally arbitrary size.
 */
export function layerHasCalibration(shape: FloorMapShape): boolean {
  return Boolean(shape.metadata?.scaleCalibrated) || shape.metadata?.source === 'vector-pdf';
}

/** Base64 grows by a third; this keeps the request well under the model's 20 MB. */
const VISION_MAX_BYTES = 14 * 1024 * 1024;

/**
 * Send the drawing at its own resolution, never a thumbnail of it.
 *
 * Only a picture beyond the cap (a 48 MP phone photo) is shrunk, and then to
 * the cap, not to some screen size: thin walls are the first thing to vanish.
 */
async function fitForVision(
  file: File,
  width: number,
  height: number,
): Promise<{ file: File; width: number; height: number }> {
  const longSide = Math.max(width, height);
  if (longSide <= PLAN_RASTER_MAX_SIDE && file.size <= VISION_MAX_BYTES) {
    return { file, width, height };
  }
  try {
    const scale = Math.min(1, PLAN_RASTER_MAX_SIDE / longSide);
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    const bmp = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    if (!ctx) return { file, width, height };
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
    return { file: new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }), width: w, height: h };
  } catch {
    return { file, width, height };
  }
}

function roomAreaM2(shape: FloorMapShape): number {
  const points = (shape.coordinates as PolygonCoordinates).points ?? [];
  const k = worldToMm(1);
  return polygonAreaMM2(points.map((p) => ({ x: p.x * k, y: p.y * k }))) / 1_000_000;
}

async function layerAsFile(shape: FloorMapShape): Promise<File | null> {
  if (!shape.imageUrl) return null;
  const signed = await getFileUrl(shape.imageUrl);
  if (!signed) return null;
  const blob = await (await fetch(signed)).blob();
  const name = shape.name || 'ritning.png';
  return new File([blob], name, { type: blob.type || 'image/png' });
}

/**
 * Read the drawing behind a layer and return geometry placed ON that layer.
 *
 * Returns null when the layer cannot be read at all — the caller says so rather
 * than silently producing an empty plan.
 */
export async function analyzeLayer(shape: FloorMapShape): Promise<TraceResult | null> {
  const file = await layerAsFile(shape);
  if (!file) return null;

  let naturalWidth = 0;
  let naturalHeight = 0;
  try {
    const bmp = await createImageBitmap(file);
    naturalWidth = bmp.width;
    naturalHeight = bmp.height;
    bmp.close?.();
  } catch {
    return null;
  }
  if (!naturalWidth || !naturalHeight) return null;

  const c = shape.coordinates as ImageCoordinates;
  const size = effectiveImageSize(c, { width: naturalWidth, height: naturalHeight });
  if (!size.width) return null;

  // THE POINT OF CALIBRATING FIRST: the layer's on-canvas width already says how
  // many millimetres the drawing spans, so the ratio is measured, not assumed.
  const layerSpanMM = worldToMm(size.width);
  const layerHeightMM = worldToMm(size.height);
  const sent = await fitForVision(file, naturalWidth, naturalHeight);
  const ratio = layerSpanMM / sent.width;

  const result = await analyzeFloorPlan(sent.file, ratio, sent.width, sent.height);

  const scaleWasGuessed = !layerHasCalibration(shape);
  const traceId = `trace-${shape.id}-${Date.now()}`;

  const verdict = checkPlanPlausibility({
    rooms: result.rooms ?? [],
    wallCount: result.walls?.length ?? 0,
    sheet: { widthMM: layerSpanMM, heightMM: layerHeightMM },
  });
  if (!verdict.ok) {
    return { stages: [], scaleWasGuessed, rejected: verdict.reasons, traceId };
  }

  // The model works in the picture's own frame; put the geometry where the
  // layer actually sits.
  const shapes = floorPlanResultToShapes(result, shape.planId ?? '', { x: c.x, y: c.y }).map(
    (s): FloorMapShape => {
      const tagged: FloorMapShape = {
        ...s,
        metadata: {
          ...s.metadata,
          traceId,
          traceLayerId: shape.id,
          ...(scaleWasGuessed ? { scaleGuessed: true } : {}),
        },
      };
      if (s.type === 'room') tagged.area = parseFloat(roomAreaM2(s).toFixed(2));
      return tagged;
    },
  );

  const rooms = shapes.filter((s) => s.type === 'room');
  const walls = shapes.filter((s) => s.type === 'wall');
  const details = shapes.filter((s) => s.type !== 'room' && s.type !== 'wall');

  return {
    stages: [
      { id: 'rooms', shapes: rooms },
      { id: 'walls', shapes: walls },
      { id: 'details', shapes: details },
    ],
    scaleWasGuessed,
    rejected: null,
    traceId,
  };
}
