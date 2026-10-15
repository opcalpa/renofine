/**
 * A glass wall (BACKLOG wall-niche-and-glass): the wall's material says glass,
 * or Väggdetaljer chose it (`metadata.wallKind`, see wallKind.ts).
 * The plan draws it as a hairline double line, the wall view and 3D see
 * through it. Typed "Glas" in Konstruktion works the same as the toggle.
 */

export const GLASS_MATERIAL = 'Glas';

export const isGlassWall = (
  wall: { material?: string | null; metadata?: { wallKind?: unknown; [key: string]: unknown } } | null | undefined
): boolean => {
  const kind = wall?.metadata?.wallKind;
  if (kind === 'glass') return true;
  if (kind === 'wall' || kind === 'railing') return false;
  return !!wall?.material && /^(glas|glass)\b/i.test(wall.material.trim());
};

/** Pale tint for glass on paper: reads as a pane, not as a coloured wall. */
export const GLASS_TINT = '#eaf1f2';
