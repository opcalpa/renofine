/**
 * The colours a project already uses with a code or make — offered first in
 * every colour picker so the same white is chosen in every room.
 */

import { normaliseHex, paintLabel, type PaintColour, type PaintSpec } from '@/lib/paintColour';
import type { FloorMapShape } from '../types';

/** Colours with a code or make used anywhere in the project's plan, newest last, at most `max`. */
export function projectPaints(shapes: FloorMapShape[], max = 5): PaintColour[] {
  const found: PaintColour[] = [];
  const add = (hex: string | null | undefined, spec: PaintSpec | null | undefined) => {
    if (!spec || !paintLabel(spec)) return;
    const p = { ...spec, hex: normaliseHex(hex) };
    if (!found.some((f) => paintLabel(f) === paintLabel(p) && f.hex === p.hex)) found.push(p);
  };
  for (const s of shapes) {
    if (s.type === 'room') add(s.wallSurfaceColor, s.wallPaint);
    if (s.type === 'wall') {
      add(s.sides?.front?.color, s.sides?.front?.paint);
      add(s.sides?.back?.color, s.sides?.back?.paint);
    }
    const meta = s.metadata as { paint?: PaintSpec } | undefined;
    if (meta?.paint) add(s.color, meta.paint);
  }
  // "NCS S 0502-Y" and "NCS S 0502-Y · Alcro" are one colour met half-written:
  // keep the fuller one (blind review 5 nov, fynd 5).
  const fullest = found.filter(
    (p) =>
      !found.some(
        (f) =>
          f !== p &&
          f.hex === p.hex &&
          (f.code?.trim() ?? '') === (p.code?.trim() ?? '') &&
          (paintLabel(f) ?? '').length > (paintLabel(p) ?? '').length &&
          (paintLabel(f) ?? '').startsWith(paintLabel(p) ?? '\u0000'),
      ),
  );
  return fullest.slice(-max);
}
