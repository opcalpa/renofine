/**
 * The walls' bands and paint as lines a worker reads in the room's
 * instructions: "Vägg mot Kök: kakel till 2 050 mm, ovanför målat NCS S 0502-Y".
 * Every word comes from the locale (the worker's language); the room name and
 * the paint code are written as the owner wrote them.
 */

import type { WallFinish } from './roomObjectShared';

type Translate = (key: string, fallback: string, options?: Record<string, unknown>) => string;

const MATERIAL_FALLBACK: Record<string, string> = {
  tile: 'kakel',
  mosaic: 'mosaik',
  stone: 'natursten',
  panel: 'panel',
  concrete: 'betong',
};

/** One line per wall face looking into the room, the walls toward a named room first. */
export function wallFinishLines(finishes: WallFinish[] | undefined, roomId: string, t: Translate, locale: string): string[] {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const metres = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const rows = (finishes ?? [])
    .filter((f) => f.roomId === roomId && (f.band || f.paint))
    .sort((a, b) => (a.otherRoomName ? 0 : 1) - (b.otherRoomName ? 0 : 1) || (a.otherRoomName ?? '').localeCompare(b.otherRoomName ?? '') || b.lengthMM - a.lengthMM);
  const lines: string[] = [];
  for (const f of rows) {
    const wall = f.otherRoomName
      ? t('workerWalls.toward', 'Vägg mot {{room}}', { room: f.otherRoomName })
      : t('workerWalls.outer', 'Vägg {{length}} m utan rum bakom', { length: metres.format(f.lengthMM / 1000) });
    const parts: string[] = [];
    if (f.band) {
      const material = t(`workerWalls.material.${f.band.material}`, MATERIAL_FALLBACK[f.band.material] ?? f.band.material);
      parts.push(t('workerWalls.band', '{{material}} till {{height}} mm', { material, height: number.format(f.band.heightMM) }));
    }
    if (f.paint) {
      parts.push(
        f.band
          ? t('workerWalls.paintAbove', 'ovanför målat {{paint}}', { paint: f.paint })
          : t('workerWalls.paint', 'målat {{paint}}', { paint: f.paint })
      );
    }
    const line = `${wall}: ${parts.join(', ')}`;
    if (!lines.includes(line)) lines.push(line);
  }
  return lines;
}
