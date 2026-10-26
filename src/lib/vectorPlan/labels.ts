/**
 * Name detected rooms from the drawing's own text.
 *
 * An architect writes the room's name inside it ("SOVRUM", "RUM 2", "KÖK").
 * When the PDF keeps a text layer, that label is the name — no guessing. CAD
 * exports often split one label into several text runs ("RUM", "2"), so runs
 * on the same baseline are joined first. Areas and dimensions ("14,0 m²",
 * "3600") sit inside rooms too and are never names.
 *
 * Pure: page-unit text anchors in, names out. Some PDFs vectorize their text
 * (no text layer at all); every room then falls back to "Rum N".
 */

import type { Point } from './rooms.ts';
import { isFixtureCode } from './fixtures.ts';

export interface TextRun {
  str: string;
  /** Left end of the baseline, page units, y down. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RoomLabel {
  text: string;
  /** Centre of the label, page units. */
  x: number;
  y: number;
}

/** Join runs that continue each other on one baseline into whole labels. */
export function joinRuns(runs: TextRun[]): RoomLabel[] {
  const sorted = runs
    .filter((r) => r.str.trim().length > 0)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const labels: RoomLabel[] = [];
  let cur: { text: string; x0: number; x1: number; y: number; h: number } | null = null;
  const flush = () => {
    if (cur) labels.push({ text: cur.text.replace(/\s+/g, ' ').trim(), x: (cur.x0 + cur.x1) / 2, y: cur.y - cur.h / 2 });
    cur = null;
  };
  for (const r of sorted) {
    const h = r.height || 1;
    if (cur && Math.abs(r.y - cur.y) < 0.3 * h && r.x - cur.x1 < 0.8 * h && r.x >= cur.x0) {
      cur.text += (r.x - cur.x1 > 0.15 * h ? ' ' : '') + r.str;
      cur.x1 = Math.max(cur.x1, r.x + r.width);
      continue;
    }
    flush();
    cur = { text: r.str, x0: r.x, x1: r.x + r.width, y: r.y, h };
  }
  flush();
  return labels.filter((l) => l.text.length > 0);
}

/** A room name has letters and is not a measurement. */
function isNameLike(text: string): boolean {
  if (!/\p{L}{2,}/u.test(text)) return false;
  if (/^[\d\s.,]+\s*(m²|m2|kvm|mm|cm|m)?$/iu.test(text)) return false;
  if (/\d+[.,]\d+\s*(m²|m2|kvm)/iu.test(text)) return false;
  // A cupboard's or an appliance's code (TM, DM, VVB) names the box it is written in, never a room.
  return !isFixtureCode(text);
}

const isUpper = (text: string) => text === text.toLocaleUpperCase('sv-SE') && /\p{Lu}/u.test(text);

function insidePolygon(p: Point, poly: Point[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/**
 * One name per room, in room order. `rooms` are in mm; labels in page units,
 * converted with `mmPerUnit`. A room holding both a kitchen and a living-room
 * label is the open plan the architect drew as one space: "Kök/vardagsrum".
 */
export function nameRooms(
  rooms: { points: Point[]; kind?: 'balcony'; name?: string }[],
  labels: RoomLabel[],
  mmPerUnit: number,
  fallback: (n: number, kind?: 'balcony') => string,
): string[] {
  const used = new Set<string>();
  return rooms.map((room, i) => {
    const inside = labels.filter(
      (l) => isNameLike(l.text) && insidePolygon({ x: l.x * mmPerUnit, y: l.y * mmPerUnit }, room.points),
    );
    const hasKitchen = inside.some((l) => /^kök$/iu.test(l.text));
    const hasLiving = inside.some((l) => /vardagsrum/iu.test(l.text));
    let name: string;
    if (room.name) {
      // Grown from this name: matching the labels again can miss (the seed lies outside what grew).
      name = room.name;
    } else if (hasKitchen && hasLiving) {
      name = 'Kök/vardagsrum';
    } else if (inside.length) {
      const best = [...inside].sort(
        (a, b) => Number(isUpper(b.text)) - Number(isUpper(a.text)) || b.text.length - a.text.length,
      )[0];
      name = best.text;
    } else {
      name = fallback(i + 1, room.kind);
    }
    // Two rooms with one label (a label straddling a wall) stay distinguishable.
    let unique = name;
    for (let k = 2; used.has(unique); k++) unique = `${name} ${k}`;
    used.add(unique);
    return unique;
  });
}
