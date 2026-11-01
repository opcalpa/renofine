/**
 * Room sizes from the words people type (blind review 1 nov: "badrummet är 2,4 gånger 1,8" gave a room without a
 * size). Two shapes: a floor area ("6 kvm", "ca 6 m²") and two sides ("2,4 x 1,8", "240 gånger 180 cm"). A size
 * belongs to the room named closest before it; with one room it belongs to that room.
 */

const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const UNIT = String.raw`(mm|cm|m|meter)?`;
const SIDES = new RegExp(String.raw`${NUM}\s*${UNIT}\s*(?:x|×|\*|gånger|ggr|by|times)\s*${NUM}\s*${UNIT}(?![\p{L}²2])`, 'giu');
const AREA = new RegExp(String.raw`${NUM}\s*(?:m²|m2|kvm|kvadrat(?:meter)?|sq\s?m|square\s+met(?:er|re)s?)(?!\p{L})`, 'giu');

const num = (s: string) => Number(s.replace(',', '.'));

/** A side in metres: the unit when written, else by size (2,4 m, 240 cm, 2400 mm). */
function metres(value: number, unit: string | undefined): number {
  const u = unit?.toLowerCase();
  if (u === 'mm') return value / 1000;
  if (u === 'cm') return value / 100;
  if (u === 'm' || u === 'meter') return value;
  if (value >= 1000) return value / 1000;
  if (value >= 30) return value / 100;
  return value;
}

/** Where each room is mentioned: its name, or its name without a trailing number ("Sovrum 2" → "sovrum"). */
function mentions(text: string, rooms: string[]): Array<{ room: string; at: number }> {
  const lower = text.toLowerCase();
  const out: Array<{ room: string; at: number }> = [];
  for (const room of rooms) {
    const stems = [room.toLowerCase().trim(), room.toLowerCase().replace(/\s*\d+$/, '').trim()].filter((s) => s.length >= 2);
    for (const stem of new Set(stems)) {
      let i = lower.indexOf(stem);
      while (i >= 0) {
        out.push({ room, at: i });
        i = lower.indexOf(stem, i + stem.length);
      }
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

export function roomSizesFromText(text: string, rooms: string[]): Record<string, number> {
  const found: Array<{ at: number; sqm: number }> = [];
  for (const m of text.matchAll(SIDES)) {
    const a = metres(num(m[1]), m[2] ?? m[4]);
    const b = metres(num(m[3]), m[4] ?? m[2]);
    found.push({ at: m.index ?? 0, sqm: a * b });
  }
  for (const m of text.matchAll(AREA)) found.push({ at: m.index ?? 0, sqm: num(m[1]) });

  const named = mentions(text, rooms);
  const sizes: Record<string, number> = {};
  for (const { at, sqm } of found) {
    if (!(sqm >= 0.5 && sqm <= 500)) continue;
    const before = named.filter((n) => n.at <= at).pop();
    const room = before?.room ?? (rooms.length === 1 ? rooms[0] : undefined);
    if (room && sizes[room] === undefined) sizes[room] = Math.round(sqm * 10) / 10;
  }
  return sizes;
}
