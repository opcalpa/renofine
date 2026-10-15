/** Spots on a track: as many as set (`metadata.spots`), else one per 400 mm, never fewer than two. */
export const trackSpots = (widthMM: number, set?: unknown) =>
  typeof set === 'number' && set >= 1 ? Math.round(set) : Math.max(2, Math.round(widthMM / 400));
