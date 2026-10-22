/**
 * What kind of room a room is: one field, guessed in a fixed order, never forced.
 *
 * A type chosen by hand (a chip in the naming dialog, Golvdetaljer, or the
 * import that knows a balcony from the drawing) is stored as
 * `metadata.roomType` and wins. Without one the type is read live, so a room
 * renamed "Badrum" is a bathroom at once:
 *
 *   1. the name, in our five languages plus common English;
 *   2. the fixtures standing in it, when the name says nothing ("Rum 3");
 *   3. a numbered room the architect's sheet named ("RUM 3") is a bedroom;
 *   4. otherwise `other`. A room the editor numbered itself ("Rum 1") is not
 *      guessed: the number is ours, not a word about the room (blind review 22 okt).
 *
 * What a type MEANS (which area it counts as, what its outer edges are) is
 * `roomRules`, the only place that knows; this file only tells the type.
 */

import type { FloorMapShape, PolygonCoordinates } from '../types';
import { pointInPolygon } from '../editor/geometry/pointInPolygon';

export const ROOM_TYPES = ['bedroom', 'living', 'kitchen', 'bathroom', 'wc', 'laundry', 'hall', 'storage', 'balcony', 'other'] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

export type RoomTypeSource = 'chosen' | 'name' | 'fixtures' | 'none';

export interface ResolvedRoomType {
  type: RoomType;
  from: RoomTypeSource;
}

export const isRoomType = (v: unknown): v is RoomType => typeof v === 'string' && (ROOM_TYPES as readonly string[]).includes(v);

/** Letters only, never \b: \b does not know å, ä, ö (feedback_regex_word_boundary_multilingual). */
const words = (list: string[]) => new RegExp(`(?<!\\p{L})(?:${list.join('|')})(?!\\p{L})`, 'iu');

/** Kept as a list: the room list's icon table matches on the same words. */
export const OUTDOOR_ROOM_WORDS = ['balkong', 'balcony', 'altan', 'uteplats', 'terrass', 'terrace', 'patio', 'loggia', 'balkon', 'terrasse', 'balcon', 'terraza', 'deck'];

// Order matters: the first type whose words appear wins. "Kök/vardagsrum" is
// the kitchen; "WC/D" (WC med dusch) is a bathroom, a bare "WC" is not.
const NAME_RULES: [RoomType, RegExp][] = [
  ['balcony', words(OUTDOOR_ROOM_WORDS)],
  ['bathroom', words(['badrum', 'bad', 'dusch', 'duschrum', 'wc\\s*/\\s*d', 'wc/dusch', 'bathroom', 'bath', 'shower', 'badezimmer', 'dusche', 'salle de bains?', "salle d'eau", 'baño', 'bano'])],
  ['wc', words(['wc', 'toalett', 'toa', 'gäst-wc', 'toilet', 'toilette', 'gäste-wc', 'aseo'])],
  ['kitchen', words(['kök', 'kokvrå', 'pentry', 'kitchen', 'kitchenette', 'küche', 'kuche', 'cuisine', 'cocina'])],
  ['laundry', words(['tvätt', 'tvättstuga', 'tvättrum', 'laundry', 'utility', 'waschküche', 'hauswirtschaftsraum', 'buanderie', 'lavadero'])],
  ['hall', words(['hall', 'hallen', 'entré', 'entre', 'korridor', 'vestibul', 'passage', 'hallway', 'corridor', 'entrance', 'entry', 'kpr', 'kapprum', 'foyer', 'flur', 'diele', 'entrée', 'couloir', 'pasillo', 'recibidor'])],
  ['storage', words(['förråd', 'frd', 'förr', 'klädkammare', 'klk', 'walk-in', 'storage', 'closet', 'abstellraum', 'cellier', 'placard', 'trastero'])],
  ['living', words(['vardagsrum', 'allrum', 'familjerum', 'tv-rum', 'salong', 'living', 'living room', 'lounge', 'wohnzimmer', 'salon', 'séjour', 'sala', 'salón'])],
  ['bedroom', words(['sovrum', 'barnrum', 'gästrum', 'bedroom', 'schlafzimmer', 'kinderzimmer', 'chambre', 'dormitorio', 'habitación'])],
];

/**
 * Spaces a listing never counts in the home's boarea (SS 21054 biarea): the garage, the boiler room,
 * the refuse room, a cold store or attic. Read from the name, whatever type the room has, so a broker's
 * "Garage" does not take the area the person gave for the home (blind review 19 okt: 128 → 197,8).
 */
const SECONDARY_AREA = words(['garage', 'carport', 'pannrum', 'panna', 'panncentral', 'soprum', 'sop', 'sopor', 'kallförråd', 'kallvind', 'kattvind', 'vind', 'boiler room', 'heizungsraum', 'chaufferie']);

export const isSecondaryAreaName = (name: string | null | undefined): boolean => !!name && SECONDARY_AREA.test(name);

/** "Rum 3", "Room 3": a number, not a name. A bedroom only where an architect's sheet wrote it. */
const NUMBERED_ROOM = /^\s*(rum|room|zimmer|pièce|habitación)\s*\d+\s*$/iu;

export function roomTypeFromName(name: string | null | undefined): RoomType | null {
  const n = name?.trim();
  if (!n || NUMBERED_ROOM.test(n)) return null;
  return NAME_RULES.find(([, re]) => re.test(n))?.[0] ?? null;
}

/** What a fixture standing in a room says about the room. */
export type FixtureSign = 'shower' | 'toilet' | 'kitchen' | 'washer' | 'bed';

const SIGN_BY_OBJECT: [RegExp, FixtureSign][] = [
  [/^plumbing_(shower|rain_shower|bathtub)|^shower_|^bathtub_/, 'shower'],
  [/^plumbing_toilet|^toilet_/, 'toilet'],
  [/^(cooktop|oven|refrigerator|freezer|range_hood|dishwasher|kitchen_sink|stove_|sink_kitchen)/, 'kitchen'],
  [/^plumbing_washing_machine|^washing_machine|^tumble_dryer/, 'washer'],
  [/^(furniture_bed|bed_)/, 'bed'],
];

const SIGN_BY_IMPORTED: Record<string, FixtureSign> = { bathtub: 'shower', toilet: 'toilet', kitchen_unit: 'kitchen' };

export function fixtureSign(shape: FloorMapShape): FixtureSign | null {
  const imported = shape.metadata?.fixtureKind as string | undefined;
  if (imported && SIGN_BY_IMPORTED[imported]) return SIGN_BY_IMPORTED[imported];
  const id = shape.metadata?.unifiedObjectId as string | undefined;
  if (!id) return null;
  return SIGN_BY_OBJECT.find(([re]) => re.test(id))?.[1] ?? null;
}

/** Shower or bath beats a toilet (a WC with a shower is a bathroom); a kitchen beats a washer beside it. */
export function roomTypeFromFixtures(signs: FixtureSign[]): RoomType | null {
  const has = (s: FixtureSign) => signs.includes(s);
  if (has('shower')) return 'bathroom';
  if (has('toilet')) return 'wc';
  if (has('kitchen')) return 'kitchen';
  if (has('washer')) return 'laundry';
  if (has('bed')) return 'bedroom';
  return null;
}

/** The signs of the fixtures whose placement point lies inside the room. */
export function fixtureSignsInRoom(room: FloorMapShape, shapes: FloorMapShape[]): FixtureSign[] {
  const points = (room.coordinates as PolygonCoordinates)?.points;
  if (!points || points.length < 3) return [];
  const signs: FixtureSign[] = [];
  for (const s of shapes) {
    if (s.type === 'room' || s.type === 'wall' || (s.planId && room.planId && s.planId !== room.planId)) continue;
    const sign = fixtureSign(s);
    if (!sign) continue;
    const x = s.metadata?.placementX as number | undefined;
    const y = s.metadata?.placementY as number | undefined;
    if (typeof x === 'number' && typeof y === 'number' && pointInPolygon({ x, y }, points)) signs.push(sign);
  }
  return signs;
}

/**
 * The guess, in order: name > fixtures > a numbered room read off a drawing is a bedroom > other.
 * `readOffDrawing`: the number came from the architect's text layer, not from the editor.
 */
export function guessRoomType(name: string | null | undefined, signs: FixtureSign[], readOffDrawing = false): ResolvedRoomType {
  const byName = roomTypeFromName(name);
  if (byName) return { type: byName, from: 'name' };
  const byFixtures = roomTypeFromFixtures(signs);
  if (byFixtures) return { type: byFixtures, from: 'fixtures' };
  if (readOffDrawing && name && NUMBERED_ROOM.test(name)) return { type: 'bedroom', from: 'name' };
  return { type: 'other', from: 'none' };
}

/** The room's type: the one chosen, else the guess. Pass `shapes` to let the fixtures speak. */
export function roomTypeOf(room: FloorMapShape, shapes: FloorMapShape[] = []): ResolvedRoomType {
  const chosen = room.metadata?.roomType;
  if (isRoomType(chosen)) return { type: chosen, from: 'chosen' };
  // Drawings imported before the field existed carry the import's balcony flag.
  if (room.metadata?.outdoor === true) return { type: 'balcony', from: 'chosen' };
  // Imported with the sheet's own name, not one the import made up for a room it could not read.
  const readOffDrawing = !!room.metadata?.importId && !room.metadata?.importUnnamed;
  return guessRoomType(room.name, shapes.length ? fixtureSignsInRoom(room, shapes) : [], readOffDrawing);
}

/**
 * The stored type after a rename. A new name that tells a type ("Badrum") decides again; one that
 * does not ("Rum 2") keeps the type the room had, also one only its old name told ("Kök" renamed
 * "Rum 2" stays a kitchen), so a rename never turns a room into "Annat" without a word (fynd 3b).
 */
export function roomTypeAfterRename(room: FloorMapShape, newName: string): RoomType | undefined {
  if (roomTypeFromName(newName)) return undefined;
  const now = roomTypeOf(room);
  if (now.from === 'chosen') return isRoomType(room.metadata?.roomType) ? room.metadata.roomType : now.type;
  return now.from === 'name' ? now.type : undefined;
}
