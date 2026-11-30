/**
 * The front the wall view draws — doors, drawers, handles, the plinth, the
 * appliance's code — painted onto the face of the object's box in 3D, so a
 * kitchen reads as a kitchen and not as coloured boxes. Same grammar, same
 * prims, same ink: the model and the drawing cannot disagree.
 */
import * as THREE from 'three';
import { elevationPrims, type GrammarContext } from '../../objectLibrary/grammar/rules';
import { CODE_FALLBACK, OBJECT_STYLE, lineInk } from '../../objectLibrary/grammar/objectStyle';
import { fillColor, primPath } from '../../objectLibrary/grammar/toSymbol';
import type { GrammarSpec, ObjectCode } from '../../objectLibrary/grammar/types';
import { drawSlabPattern, seedOf } from '../../canvas/utils/slabPattern';

/** Kinds whose wall-view drawing IS their front; the rest (a sofa, a sink) keep a plain box or have a form (wetRoomForms.ts). */
const FRONTED = new Set(['cabinet', 'appliance', 'wardrobe', 'shelf', 'radiator', 'radiatorCover', 'flushPlate', 'fireplace', 'tv', 'artwork']);
const PX_PER_MM = 0.6;
const MAX_PX = 1536;

/** A built-in tub's tiled front is its face; a free-standing tub stays a plain box. */
export const hasFront = (spec?: GrammarSpec) =>
  !!spec && (FRONTED.has(spec.kind) || (spec.kind === 'bathtub' && !!spec.builtIn));

export function frontTexture(
  spec: GrammarSpec,
  w: number,
  h: number,
  ctx: GrammarContext,
  color: string | null,
  /** The code in the reader's language ("RF" for a fridge in English, "K" in Swedish), as the plan prints it. */
  codeText: (code: ObjectCode) => string = (code) => CODE_FALLBACK[code]
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined' || w <= 0 || h <= 0) return null;
  const k = Math.min(PX_PER_MM, MAX_PX / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * k);
  canvas.height = Math.ceil(h * k);
  const g = canvas.getContext('2d');
  if (!g) return null;
  const base = color ?? OBJECT_STYLE.tone;
  g.fillStyle = base;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.scale(k, k);
  g.lineJoin = 'round';
  for (const p of elevationPrims(spec, { w, d: h }, ctx)) {
    if (p.t === 'code') {
      g.fillStyle = OBJECT_STYLE.ink;
      g.font = `300 ${Math.min(w, h) * 0.08}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(codeText(p.code), p.x, p.y);
      continue;
    }
    if (p.t === 'pattern') {
      g.save();
      g.translate(p.x, p.y);
      drawSlabPattern(g, p.look, p.w, p.h, { pxPerMm: k, seed: seedOf(JSON.stringify(spec)) });
      g.restore();
      continue;
    }
    if (p.t === 'note') continue;
    const d = primPath(p);
    if (!d) continue;
    const path = new Path2D(d);
    const fill = fillColor(p.fill, color);
    if (fill) {
      g.fillStyle = fill;
      g.fill(path);
    }
    // Screen-like weights: about two texture pixels for an outline, one for a hairline.
    g.lineWidth = (OBJECT_STYLE.linePx[p.line] * 1.6) / k;
    g.strokeStyle = lineInk(p.line);
    g.stroke(path);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
