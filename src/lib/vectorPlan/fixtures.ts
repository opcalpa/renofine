/**
 * What a drawn fixture is, told from its size and the room it stands in.
 *
 * Honest by construction: a label is only given when the measured size (and,
 * where it matters, the room) supports it. A 500×450 box in a corridor is a
 * wardrobe; a 700×1600 box in a bathroom is a bathtub; anything the numbers
 * do not pin down is "Objekt" — the user renames it with one click, which is
 * better than a confident wrong guess. Text the architect wrote inside the box
 * ("DW", "WASHING MACHINE") is the drawing's own word and wins over size.
 *
 * Pure: no i18n here. `labelKey` is the translation key, `label` the Swedish
 * default (the eval prints it; the importer passes it as the t() fallback).
 */

import type { Fixture } from './fixtureShapes.ts';

export type FixtureKind = 'wardrobe' | 'bathtub' | 'shower' | 'basin' | 'toilet' | 'appliance' | 'stove' | 'kitchen_unit' | 'kitchen_sink' | 'stair' | 'chimney' | 'object';

export interface FixtureClass {
  kind: FixtureKind;
  labelKey: string;
  label: string;
  /**
   * The library object, when the drawing says more than the kind: a toilet
   * drawn wall-hung, an appliance the architect named ("DW", "kyl").
   */
  objectId?: string;
}

const LABELS: Record<FixtureKind, string> = {
  wardrobe: 'Garderob',
  bathtub: 'Badkar',
  shower: 'Dusch',
  basin: 'Tvättställ',
  toilet: 'WC',
  appliance: 'Vitvara',
  stove: 'Spis',
  kitchen_unit: 'Köksinredning',
  kitchen_sink: 'Diskho',
  stair: 'Trappa',
  chimney: 'Murstock',
  object: 'Objekt',
};

const KEYS: Record<FixtureKind, string> = {
  wardrobe: 'wardrobe',
  bathtub: 'bathtub',
  shower: 'shower',
  basin: 'basin',
  toilet: 'toilet',
  appliance: 'appliance',
  stove: 'stove',
  kitchen_unit: 'kitchenUnit',
  kitchen_sink: 'kitchenSink',
  stair: 'stair',
  chimney: 'chimney',
  object: 'object',
};

/** A kind as the import names it, for a thing whose kind is already known. */
export const fixtureClass = (kind: FixtureKind): FixtureClass => as(kind);

const as = (kind: FixtureKind, objectId?: string): FixtureClass => ({
  kind,
  labelKey: `floormap.fixtures.${KEYS[kind]}`,
  label: LABELS[kind],
  ...(objectId ? { objectId } : {}),
});

type RoomKind = 'wet' | 'kitchen' | 'hall' | 'other' | 'unknown';

/** Letters only, never \b: \b does not know å, ä, ö. */
const word = (re: string) => new RegExp(`(?<!\\p{L})(?:${re})(?!\\p{L})`, 'iu');
const WET = word('bad|badrum|wc|toalett|dusch|tvätt|tvättstuga|bathroom|toilet|shower|laundry');
const KITCHEN = word('kök|kok|kitchen|pentry');
/** A room a WC belongs in (a laundry is wet too, but has no WC). */
const BATH = word('bad|badrum|wc|toalett|bathroom|toilet|dusch');
const HALL = word('hall|hallen|korridor|entré|entre|corridor|hallway|passage|förråd|klädkammare|walk-in');

function roomKind(name: string | undefined): RoomKind {
  if (!name) return 'unknown';
  if (WET.test(name)) return 'wet';
  if (KITCHEN.test(name)) return 'kitchen';
  if (HALL.test(name)) return 'hall';
  return 'other';
}

/** The architect's own word for an appliance: abbreviations as written on Swedish and English plans. */
const APPLIANCE_ABBR = /^(F|RF|K|KS|KF|KYL|FRYS|DM|DW|TM|TT|MW|UGN|OVEN|OWEN)$/iu;
const APPLIANCE_WORD = word('washing machine|washing|tvättmaskin|torktumlare|diskmaskin|kylskåp|frysskåp|kyl|frys|dryer|fridge|freezer|dishwasher|oven|ugn|microwave|mikro');

/** Which appliance the architect's word names, as the library object for it. */
const APPLIANCE_OBJECT: [RegExp, string][] = [
  // K/F is one box, a fridge-freezer (Treor 26 okt), before F alone says freezer.
  [word('K/F|KF|KYL/FRYS|kyl/frys|kylfrys|fridge.?freezer'), 'fridge_freezer'],
  [word('F|FRYS|frysskåp|frys|freezer'), 'freezer'],
  [word('RF|K|KS|KYL|kylskåp|kyl|fridge|refrigerator'), 'refrigerator'],
  [word('DM|DW|diskmaskin|dishwasher'), 'dishwasher'],
  [word('UGN|OVEN|OWEN|ugn|oven'), 'oven'],
  [word('TM|tvättmaskin|washing machine|washing'), 'plumbing_washing_machine'],
];

/**
 * A cupboard marked with its code on a Swedish plan (G, L, S, ST, SK, HS; Ekonomifokus' list of
 * plan symbols). KS is a fridge (kylskåp), read with the appliances.
 */
const CUPBOARD_OBJECT: [RegExp, string][] = [
  [/^G$/u, 'furniture_wardrobe'],
  [/^L$/u, 'linen_cupboard'],
  [/^ST$/u, 'cleaning_cupboard'],
  [/^SK$/u, 'pantry_cabinet'],
  [/^HS$/u, 'tall_cabinet'],
  [/^S$/u, 'cupboard_tall'],
];

/** Shelves and wardrobes written out, and the water heater: furnishing words a picture labels like a room. */
const FURNISHING_WORD = /^(VVB|HYLLOR|HYLLA|GARDEROB|GARDEROBER|GARD)$/iu;

/**
 * A label that names a cupboard or an appliance, not a room: "G", "L", "K/F", "TM/TT", "Hyllor".
 * The vision model lists them with the rooms on a broker's picture (held-out 19 Oct: 10 such
 * "rooms", 6 on one plan), so they never seed one.
 */
export function isFixtureCode(label: string): boolean {
  const parts = label.trim().replace(/\.$/u, '').split(/\s*[/+&]\s*|\s+/u).filter(Boolean);
  if (!parts.length) return false;
  return parts.every((p) => APPLIANCE_ABBR.test(p) || FURNISHING_WORD.test(p) || CUPBOARD_OBJECT.some(([re]) => re.test(p.toUpperCase())));
}

function cupboardObject(says: string[]): string | undefined {
  for (const t of says) for (const [re, id] of CUPBOARD_OBJECT) if (re.test(t.toUpperCase())) return id;
  return undefined;
}

function applianceObject(says: string[]): string | undefined {
  for (const t of says) for (const [re, id] of APPLIANCE_OBJECT) if (re.test(t)) return id;
  return undefined;
}

/** A hob's rings: four burners drawn as rings are a dozen circles and more; a sink with its tap a handful. */
const HOB_RINGS = 12;

/** Drawn sizes are nominal; 499.96 mm read off a PDF is a 500 mm module. */
const between = (v: number, lo: number, hi: number) => {
  const r = Math.round(v / 5) * 5;
  return r >= lo && r <= hi;
};

export interface FixtureContext {
  /** The room holds a bathtub: it is a wet room even without a name. */
  wetRoom?: boolean;
  /** The room holds a kitchen run (see classifyFixtures): a kitchen even without a name. */
  kitchenRoom?: boolean;
  /** Text written inside the fixture's outline. */
  text?: string[];
}

export function classifyFixture(
  f: Pick<Fixture, 'w' | 'h' | 'againstWall'> & Partial<Pick<Fixture, 'inner' | 'drains' | 'rounded' | 'part' | 'picture' | 'solid'>>,
  roomName?: string,
  context: FixtureContext = {},
): FixtureClass {
  // A building part was read from its own drawing (stairs.ts): what it is, is already known.
  if (f.part) return as(f.part.kind, f.part.kind === 'stair' ? 'structure_stair_straight' : 'structure_chimney');
  const s = Math.min(f.w, f.h), l = Math.max(f.w, f.h);
  const named = roomKind(roomName);
  // A kitchen run outweighs a drain: the sink in it would otherwise make the kitchen a wet room.
  const room = named !== 'unknown' ? named : context.kitchenRoom ? 'kitchen' : context.wetRoom ? 'wet' : 'unknown';
  // A broker draws the hob as a black box in the counter (Treor 26 okt): a chimney anywhere else.
  if (f.solid && room === 'kitchen') return as('stove');
  // A hob drawn as its burners' rings (Gotlandsgatan 27 nov: 55 small circles in a 780 square), never a sink's one
  // or two drains and the bowl's curves.
  if (room === 'kitchen' && f.picture && (f.drains ?? 0) >= HOB_RINGS && between(s, 450, 950) && l <= 1000) return as('stove');
  const says = (context.text ?? []).map((t) => t.trim()).filter(Boolean);
  // "Plats för TM" names its appliance in its last word: test each word, not only the whole label.
  const saysAppliance = says.some((t) => APPLIANCE_WORD.test(t) || t.split(/[\s.,:/]+/u).some((w) => APPLIANCE_ABBR.test(w)));
  if (saysAppliance && between(s, 400, 750) && l <= 900) {
    return as('appliance', applianceObject(says));
  }
  // A box with a cupboard's code in it is that cupboard, wherever it stands (SK and ST in a kitchen, L in a hall).
  const cupboard = cupboardObject(says);
  if (cupboard && between(s, 300, 800) && between(l, 300, 2400)) return as('wardrobe', cupboard);
  if (room !== 'kitchen' && room !== 'hall' && room !== 'other' && between(s, 650, 800) && between(l, 1400, 1800)) {
    return as('bathtub');
  }
  // Sanitary ware's own signature, for rooms the drawing does not name: a box
  // with a drain is a basin, a small box with rounded corners and no drain a
  // wall-hung toilet (drawn about 300 × 450; its cistern is in the wall).
  const sanitaryRoom = room === 'wet' || room === 'unknown';
  if (sanitaryRoom && (f.drains ?? 0) > 0 && between(s, 150, 700) && l <= 1800) return as('basin');
  if (sanitaryRoom && f.rounded && !f.drains && between(s, 250, 450) && between(l, 380, 750)) return as('toilet', 'plumbing_toilet_wall_hung');
  if (room === 'wet') {
    if (between(s, 350, 450) && between(l, 600, 750)) return as('toilet');
    // A broker's WC is a small outline against the wall with nothing set in it; a basin has its bowl or its tap.
    if (f.picture && f.againstWall && !f.inner && !f.drains && between(s, 300, 450) && between(l, 380, 750)) return as('toilet');
    // A square of a shower tray, its drain or its head drawn in it.
    if (between(s, 700, 1000) && between(l, 700, 1000) && ((f.drains ?? 0) > 0 || f.inner)) return as('shower');
    if (between(s, 350, 650) && between(l, 400, 700)) return as('basin');
    return as('object');
  }
  if (room === 'kitchen') {
    // The bowl and its drain in a counter-deep unit: the sink, not an appliance.
    if ((f.drains ?? 0) > 0 && between(s, 400, 700) && l <= 1200) return as('kitchen_sink');
    // A 600 module is a cabinet as often as an appliance: only one with a door
    // or a hob drawn in it is called an appliance.
    if (between(s, 540, 660) && between(l, 540, 660) && f.inner) return as('appliance');
    if (between(s, 550, 650) && f.againstWall) return as('kitchen_unit');
    return as('object');
  }
  // A broker's picture draws a wardrobe shallow (Treor's G boxes are 380–420 deep): long against a wall is enough.
  const minDepth = f.picture && l >= 1.5 * s ? 330 : 450;
  if (between(s, minDepth, 700) && between(l, 500, Infinity) && (room === 'hall' || f.againstWall)) return as('wardrobe');
  return as('object');
}

/**
 * A kitchen run: three or more counter-deep units (550–650 mm) standing side
 * by side, at least one with an appliance drawn in it (an oven door, a hob).
 * Wardrobes stand in rows too, but nothing is drawn inside a wardrobe.
 */
function kitchenRooms(fixtures: Fixture[]): Set<number> {
  const units = fixtures.filter((f) => between(Math.min(f.w, f.h), 550, 650) && Math.max(f.w, f.h) <= 1000);
  const touch = (a: Fixture, b: Fixture) => {
    const gx = Math.abs(a.x - b.x) - (a.w + b.w) / 2, gy = Math.abs(a.y - b.y) - (a.h + b.h) / 2;
    return (gx <= 40 && gy < -0.8 * Math.min(a.h, b.h)) || (gy <= 40 && gx < -0.8 * Math.min(a.w, b.w));
  };
  const out = new Set<number>();
  const seen = new Set<Fixture>();
  for (const start of units) {
    if (seen.has(start)) continue;
    const run = [start];
    seen.add(start);
    for (let i = 0; i < run.length; i++) {
      for (const u of units) {
        if (!seen.has(u) && u.room === run[i].room && touch(run[i], u)) {
          seen.add(u);
          run.push(u);
        }
      }
    }
    if (run.length >= 3 && run.some((u) => u.inner)) out.add(start.room);
  }
  return out;
}

/**
 * Classify every fixture of a plan. What a room is comes from its name when
 * the drawing has one; otherwise from what stands in it — a bathtub, a toilet
 * or a basin makes a wet room, a kitchen run a kitchen (bathrooms and kitchens are often drawn
 * without a name, and some PDFs have no text at all). `texts` are the
 * drawing's labels, in mm.
 */
/**
 * What the vision model called a box, from a cut-out around it (supabase/functions/_shared/planThings.ts), as the
 * import's class: the word says the kind, a code written in the box says which one (SK a pantry, K a fridge).
 * Null for a word the planner has no thing for (stairs, floor, a door's swing, a bed): the box is dropped.
 */
export function classOfWord(word: string, roomName: string | undefined, says: string[], kitchenRoom = false): FixtureClass | null {
  switch (word) {
    case 'toilet': return as('toilet');
    case 'basin': return as('basin');
    case 'shower': return as('shower');
    case 'bathtub': return as('bathtub');
    case 'hob': return as('stove');
    case 'kitchen_sink': return as('kitchen_sink');
    case 'wardrobe': return as('wardrobe', cupboardObject(says));
    case 'cupboard': return as('wardrobe', cupboardObject(says) ?? 'cupboard_tall');
    case 'fridge_freezer': {
      const id = applianceObject(says);
      return as('appliance', id === 'refrigerator' || id === 'freezer' ? id : 'fridge_freezer');
    }
    case 'washing_machine': return as('appliance', 'plumbing_washing_machine');
    // A worktop is the kitchen's counter; a laundry's is not a thing the planner places.
    case 'counter': return roomKind(roomName) === 'kitchen' || kitchenRoom ? as('kitchen_unit') : null;
    default: return null;
  }
}

/**
 * `words`: what the vision model called each box (classOfWord), where it was asked; the rules in mm decide the rest.
 */
export function classifyFixtures(
  fixtures: Fixture[],
  roomNames: (string | undefined)[],
  texts: { text: string; x: number; y: number }[] = [],
  words: (string | null | undefined)[] = [],
): FixtureClass[] {
  const kitchens = kitchenRooms(fixtures);
  const wet = new Set<number>();
  for (const f of fixtures) {
    const kind = classifyFixture(f, roomNames[f.room], { kitchenRoom: kitchens.has(f.room) }).kind;
    if (kind === 'bathtub' || kind === 'toilet' || kind === 'basin') wet.add(f.room);
  }
  // A code is written in ONE box: it belongs to the box it stands in whose middle is nearest, never to both
  // halves of a box the reader split in two (Gotlandsgatan 27 nov: "ST ST", "SK SK" from one ST and one SK).
  const said = new Map<number, string[]>();
  for (const t of texts) {
    let best = -1, bestD = Infinity;
    fixtures.forEach((f, i) => {
      if (Math.abs(t.x - f.x) > f.w / 2 || Math.abs(t.y - f.y) > f.h / 2) return;
      const d = Math.hypot(t.x - f.x, t.y - f.y);
      if (d < bestD) {
        best = i;
        bestD = d;
      }
    });
    if (best >= 0) said.set(best, [...(said.get(best) ?? []), t.text]);
  }
  const kinds = fixtures.map((f, i) =>
    classifyFixture(f, roomNames[f.room], {
      wetRoom: wet.has(f.room),
      kitchenRoom: kitchens.has(f.room),
      text: said.get(i) ?? [],
    }),
  );
  // A bathroom's basins with and without a drain on a picture: the drained one is the basin, a drainless one beside
  // it the WC (Gotlandsgatan 27 nov: the WC's tank and bowl read as a third basin, no WC).
  for (const room of new Set(fixtures.map((f) => f.room))) {
    const here = fixtures.map((f, i) => i).filter((i) => fixtures[i].room === room && fixtures[i].picture);
    const basins = here.filter((i) => kinds[i].kind === 'basin');
    if (here.some((i) => kinds[i].kind === 'toilet')) continue;
    const drained = basins.filter((i) => (fixtures[i].drains ?? 0) > 0);
    // Only where a WC belongs (a laundry's dry sink is a sink), and only a WC's size.
    if (!BATH.test(roomNames[room] ?? '')) continue;
    const dry = basins.filter((i) => {
      const f = fixtures[i], s = Math.min(f.w, f.h), l = Math.max(f.w, f.h);
      return !f.drains && between(s, 300, 450) && between(l, 380, 750);
    });
    if (drained.length && dry.length) kinds[dry[0]] = as('toilet');
  }
  // The model's word, where it was asked, over the rules' guess from the size (beslut 12 dec importens steg).
  fixtures.forEach((f, i) => {
    const w = words[i];
    if (w) kinds[i] = classOfWord(w, roomNames[f.room], said.get(i) ?? [], kitchens.has(f.room)) ?? as('object');
  });
  // A long box along a kitchen wall with the sink or the hob in it is the counter they sit in (Gotlandsgatan 27 nov:
  // dropped as an unknown box, its depth read 780 on a guessed scale). Asked, the counter's cut-out centres on the
  // sink it holds and is called a sink: the larger box holding a smaller one is still the counter.
  fixtures.forEach((f, i) => {
    const asked = !!words[i] && (kinds[i].kind === 'kitchen_sink' || kinds[i].kind === 'stove');
    if ((kinds[i].kind !== 'object' && !asked) || !f.picture || !f.againstWall) return;
    const s = Math.min(f.w, f.h), l = Math.max(f.w, f.h);
    if (l < 1200 || !between(s, 450, 900)) return;
    const holds = fixtures.some((g, j) => j !== i && (kinds[j].kind === 'kitchen_sink' || kinds[j].kind === 'stove') && g.room === f.room && g.w * g.h < 0.6 * f.w * f.h && Math.abs(g.x - f.x) <= f.w / 2 && Math.abs(g.y - f.y) <= f.h / 2);
    if (holds) kinds[i] = as('kitchen_unit');
  });
  // A reading laid in again at another size keeps what each thing was read as (pictureImport.ts, atArea).
  return kinds.map((k, i) => fixtures[i].readAs ?? k);
}

/**
 * Boxes the reader found twice over: one sink read as three overlapping outlines in a chain (Gotlandsgatan 27 nov).
 * Two of the same kind that cover each other for at least half of the smaller, or whose middles each lie inside the
 * other, are one thing, and so is a chain of them; the box nearest the chain's middle is kept.
 */
export function readTwice(fixtures: Pick<Fixture, 'x' | 'y' | 'w' | 'h'>[], kinds: Pick<FixtureClass, 'kind'>[]): Set<number> {
  const parent = fixtures.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let i = 0; i < fixtures.length; i++)
    for (let j = i + 1; j < fixtures.length; j++) {
      if (kinds[i].kind !== kinds[j].kind) continue;
      const a = fixtures[i], b = fixtures[j];
      const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
      const oy = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
      // Or each one's middle inside the other: a basin's outline read as two pockets beside its tap (Gotlandsgatan 12 dec).
      const within = Math.abs(a.x - b.x) <= Math.min(a.w, b.w) / 2 && Math.abs(a.y - b.y) <= Math.min(a.h, b.h) / 2;
      if (ox > 0 && oy > 0 && (ox * oy >= 0.5 * Math.min(a.w * a.h, b.w * b.h) || within)) parent[root(j)] = root(i);
    }
  const chains = new Map<number, number[]>();
  fixtures.forEach((_, i) => chains.set(root(i), [...(chains.get(root(i)) ?? []), i]));
  const drop = new Set<number>();
  for (const chain of chains.values()) {
    if (chain.length < 2) continue;
    const mx = chain.reduce((s, i) => s + fixtures[i].x, 0) / chain.length, my = chain.reduce((s, i) => s + fixtures[i].y, 0) / chain.length;
    const keep = chain.reduce((best, i) => (Math.hypot(fixtures[i].x - mx, fixtures[i].y - my) < Math.hypot(fixtures[best].x - mx, fixtures[best].y - my) ? i : best));
    for (const i of chain) if (i !== keep) drop.add(i);
  }
  return drop;
}

/** A cupboard's or an appliance's standard module: what a code with no box drawn around it stands in, mm. */
const LOOSE_CODE_MM = 600;

const inside = (p: { x: number; y: number }, poly: { x: number; y: number }[]) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
};

const toEdges = (p: { x: number; y: number }, poly: { x: number; y: number }[]) => {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i], dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
  }
  return best;
};

/**
 * A code written where the reader found no box (a cupboard walled in rather than drawn as a box: Gotlandsgatan's
 * hall G, 27 nov): the thing it names stands where it is written, a standard module, in the room it is in or nearest.
 * Codes only (G, K/F, TM …), mm.
 */
export function looseCodeFixtures(codes: { text: string; x: number; y: number }[], fixtures: Pick<Fixture, 'x' | 'y' | 'w' | 'h'>[], rooms: { points: { x: number; y: number }[] }[]): Fixture[] {
  const out: Fixture[] = [];
  for (const c of codes) {
    if (!isFixtureCode(c.text) || !rooms.length) continue;
    if (fixtures.some((f) => Math.abs(c.x - f.x) <= f.w / 2 && Math.abs(c.y - f.y) <= f.h / 2)) continue;
    let room = rooms.findIndex((r) => inside(c, r.points));
    if (room < 0) room = rooms.reduce((best, r, i) => (toEdges(c, r.points) < toEdges(c, rooms[best].points) ? i : best), 0);
    out.push({ x: c.x, y: c.y, w: LOOSE_CODE_MM, h: LOOSE_CODE_MM, rotationDeg: 0, layer: '', room, againstWall: true, inner: false, drains: 0, rounded: false, picture: true });
  }
  return out;
}
