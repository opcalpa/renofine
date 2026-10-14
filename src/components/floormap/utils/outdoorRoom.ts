/**
 * A balcony, terrace or patio is drawn as a room so it can be measured and
 * furnished, but it is not living space: SS 21054 counts only what lies
 * inside the building's walls, and an ad or a contract quotes it separately
 * ("boarea 90 m², balkong 6 m²"). The import flags it; a hand-drawn one is
 * told by its name.
 */
import type { FloorMapShape } from '../types';

export const OUTDOOR_ROOM_WORDS = ['balkong', 'balcony', 'altan', 'uteplats', 'terrass', 'terrace', 'patio', 'loggia'];

export function isOutdoorRoom(shape: FloorMapShape): boolean {
  if (shape.metadata?.outdoor === true) return true;
  const name = (shape.name ?? '').toLocaleLowerCase('sv-SE');
  return OUTDOOR_ROOM_WORDS.some((w) => name.includes(w));
}
