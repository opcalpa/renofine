/**
 * A slab's look (slabPattern) painted in its colour onto a texture, for the
 * worktop's top and the faces of the user's own boxes in 3D. Plain materials
 * get none: the face is just its colour.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { drawSlabPattern, seedOf, type SlabLook } from '../../canvas/utils/slabPattern';

const TEXTURE_PX_PER_MM = 0.6;
const MAX_PX = 2048;

export function slabTexture(look: SlabLook, length: number, depth: number, tint: string, seedKey: string): THREE.CanvasTexture | null {
  if (look === 'plain' || typeof document === 'undefined' || length <= 0 || depth <= 0) return null;
  const k = Math.min(TEXTURE_PX_PER_MM, MAX_PX / Math.max(length, depth));
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(length * k);
  canvas.height = Math.ceil(depth * k);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(k, k);
  drawSlabPattern(ctx, look, length, depth, { pxPerMm: k, seed: seedOf(seedKey) });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * One texture per face size, disposed when the slab changes. `sizes` = [length, depth] per face;
 * the first face is seeded like the plan (the slab's id), so the top shows the same veins.
 */
export function useSlabTextures(look: SlabLook, sizes: [number, number][], tint: string, seedKey: string): (THREE.CanvasTexture | null)[] {
  const key = JSON.stringify(sizes.map(([l, d]) => [Math.round(l), Math.round(d)]));
  const textures = useMemo(
    () => sizes.map(([l, d], i) => slabTexture(look, Math.round(l), Math.round(d), tint, i ? `${seedKey}:${i}` : seedKey)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key is the sizes' identity
    [look, key, tint, seedKey]
  );
  useEffect(() => () => textures.forEach((t) => t?.dispose()), [textures]);
  return textures;
}
