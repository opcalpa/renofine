/**
 * What a slab can be made of — ONE vocabulary for the worktop and for the
 * user's own boxes (Carl 2026-10-13: "det är ju bara custom skivor av olika
 * sorters material"). A kitchen bench is three wood slabs and a cushion, an
 * electrical cabinet two painted boards and a door: same materials, same looks.
 *
 * Each material has its own colour (used until a colour is chosen), its look
 * (slabPattern) and how it catches light in 3D.
 */

export const SLAB_MATERIALS = ['board', 'plywood', 'mdf', 'chipboard', 'laminate', 'marble', 'stone', 'wood', 'steel'] as const;
export type SlabMaterial = (typeof SLAB_MATERIALS)[number];

export const isSlabMaterial = (m: unknown): m is SlabMaterial =>
  typeof m === 'string' && (SLAB_MATERIALS as readonly string[]).includes(m);

/** Muted, so the drawing stays quiet. A painted board takes the fixed-furnishing tone. */
export const SLAB_MATERIAL_COLOR: Record<SlabMaterial, string> = {
  board: '#f1f0eb',
  plywood: '#e9d8b6',
  mdf: '#d3c7b3',
  chipboard: '#d8c4a0',
  laminate: '#f1f0eb',
  marble: '#eeece7',
  stone: '#c9c7c1',
  wood: '#e3cfae',
  steel: '#d5d8da',
};

/** Stone and steel catch a little light; board, laminate and wood stay matt. */
export const SLAB_FINISH: Record<SlabMaterial, { roughness: number; metalness: number }> = {
  board: { roughness: 0.85, metalness: 0 },
  plywood: { roughness: 0.85, metalness: 0 },
  mdf: { roughness: 0.9, metalness: 0 },
  chipboard: { roughness: 0.9, metalness: 0 },
  laminate: { roughness: 0.85, metalness: 0 },
  marble: { roughness: 0.45, metalness: 0 },
  stone: { roughness: 0.55, metalness: 0 },
  wood: { roughness: 0.85, metalness: 0 },
  steel: { roughness: 0.4, metalness: 0.35 },
};

export const slabFinish = (m: unknown) => (isSlabMaterial(m) ? SLAB_FINISH[m] : SLAB_FINISH.board);

/** The material's own colour; null for a painted board (the caller's tone). */
export const slabMaterialColor = (m: unknown): string | null =>
  isSlabMaterial(m) && m !== 'board' ? SLAB_MATERIAL_COLOR[m] : null;
