/**
 * The front the wall view draws — doors, drawers, handles, the plinth — painted onto the face of the object's box in
 * 3D, so a kitchen reads as a kitchen and not as coloured boxes. Same grammar, same prims, same ink: the model and the
 * drawing cannot disagree. The drawing's code letters ("K", "DM") are the sheet's key and stay off the model: in 3D
 * the thing is seen, not labelled (3D-ronden 8 dec, D4, c-80).
 */
import * as THREE from 'three';
import { elevationPrims, type GrammarContext } from '../../objectLibrary/grammar/rules';
import { OBJECT_STYLE, lineInk } from '../../objectLibrary/grammar/objectStyle';
import { fillColor, primPath } from '../../objectLibrary/grammar/toSymbol';
import type { GrammarSpec } from '../../objectLibrary/grammar/types';
import { drawSlabPattern, seedOf } from '../../canvas/utils/slabPattern';

/** Kinds whose wall-view drawing IS their front; the rest (a sofa, a sink) keep a plain box or have a form (wetRoomForms.ts, FireplaceMesh.tsx). */
// A bookcase is open boards in 3D (furnitureSolids), so books can stand in it.
const FRONTED = new Set(['cabinet', 'appliance', 'stove', 'wardrobe', 'radiator', 'radiatorCover', 'flushPlate', 'tv', 'artwork']);
const PX_PER_MM = 0.6;
const MAX_PX = 1536;

/**
 * A built-in tub's tiled front is its face; a free-standing tub stays a plain box. An extractor built into the wall
 * cabinets wears their front; one on the wall keeps its own box.
 */
export const hasFront = (spec?: GrammarSpec, ctx?: GrammarContext) =>
  !!spec && (FRONTED.has(spec.kind) || (spec.kind === 'bathtub' && !!spec.builtIn) || (spec.kind === 'hood' && !!ctx?.hoodInCabinet));

export function frontTexture(
  spec: GrammarSpec,
  w: number,
  h: number,
  ctx: GrammarContext,
  color: string | null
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
    if (p.t === 'code') continue;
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
