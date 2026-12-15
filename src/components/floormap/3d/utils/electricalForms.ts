/**
 * An outlet and a switch as what they look like on a wall, not grey boxes (Carl 10 dec): a thin cover plate, the
 * outlet's round recessed cup with its two pin holes (the European socket), the switch's round button. Plain forms in
 * the wet room's part kinds, in the object's own frame: width along the wall, +z toward the room, y up from its bottom.
 */
import type { ElectricalSpec } from '../../objectLibrary/types';
import type { WetPart } from './wetRoomForms';

const PLATE_MM = 9;
const CUP_R_MM = 19;
const PIN_R_MM = 2.4;
const PIN_SPREAD_MM = 9.5;
const BUTTON_R_MM = 21;

/** The parts for an outlet or a switch, or null for any other electrical thing (they stay boxes). */
export function electricalParts(spec: ElectricalSpec | undefined, w: number, d: number, h: number): WetPart[] | null {
  if (!spec || (spec.symbol !== 'outlet' && spec.symbol !== 'switch' && spec.symbol !== 'dimmer')) return null;
  const back = -d / 2;
  const face = back + PLATE_MM;
  const y = h / 2;
  const parts: WetPart[] = [{ t: 'block', x: 0, y, z: back + PLATE_MM / 2, w, h, d: PLATE_MM, surface: 'body' }];
  if (spec.symbol === 'switch' || spec.symbol === 'dimmer') {
    // A dimmer's knob stands out: it is turned, not pressed.
    const out = spec.symbol === 'dimmer' ? 16 : 7;
    parts.push(
      { t: 'tube', from: [0, y, face - 1], to: [0, y, face + 2], r: BUTTON_R_MM + 3, surface: 'inner' },
      { t: 'tube', from: [0, y, face], to: [0, y, face + out], r: BUTTON_R_MM, surface: 'body' }
    );
    return parts;
  }
  const n = Math.max(1, Math.min(4, spec.outlets ?? 1));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5);
    parts.push(
      // The cup: a shallow ring proud of the plate, its floor a step in, and the two pins' holes in the floor.
      { t: 'tube', from: [x, y, face], to: [x, y, face + 2], r: CUP_R_MM + 2, surface: 'inner' },
      { t: 'tube', from: [x, y, face - 4], to: [x, y, face + 0.5], r: CUP_R_MM, surface: 'body' },
      { t: 'tube', from: [x - PIN_SPREAD_MM, y, face - 4], to: [x - PIN_SPREAD_MM, y, face + 1], r: PIN_R_MM, surface: 'dark' },
      { t: 'tube', from: [x + PIN_SPREAD_MM, y, face - 4], to: [x + PIN_SPREAD_MM, y, face + 1], r: PIN_R_MM, surface: 'dark' }
    );
  }
  return parts;
}
