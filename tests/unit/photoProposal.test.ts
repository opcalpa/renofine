/**
 * Foton fyller rummet: a room's photo answers become rows to confirm and the questions a photo cannot settle.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { proposeRoom, rowsToApply, meanHex, OFF_WHITE, corrections, seenColors, colorWord, photoSeen } from '../../src/components/floormap/photos/photoProposal';
import type { RoomPhotoAnswer } from '../../supabase/functions/_shared/roomPhotos';

const c = (hex: string, name = 'vit', certainty: 'sure' | 'likely' | 'guess' = 'likely') => ({ hex, name, certainty });

function answer(over: Partial<RoomPhotoAnswer> = {}): RoomPhotoAnswer {
  return {
    room: { planRoom: 'Rum 2', alternatives: [], use: 'sovrum', why: '' },
    floor: { material: 'wood_parquet', pattern: 'herringbone', color: c('#C49A66', 'ek'), certainty: 'sure' },
    walls: { finish: 'paint', height: 'unknown', color: c('#D3CDBE', 'varm gråbeige'), aboveColor: null },
    ceiling: { color: c('#F6F4EF') },
    worktop: null,
    cabinetFronts: null,
    items: [],
    connections: [],
    questions: [],
    ...over,
  };
}
const ROOMS = ['Rum 1', 'Rum 2', 'RUM 3', 'Rum 5'];

test('floor, walls and ceiling become rows, herringbone parquet in the panel\'s own words', () => {
  const p = proposeRoom([answer(), answer()], {}, ROOMS);
  assert.equal(p.planRoom, 'Rum 2');
  const floor = p.rows.find((r) => r.kind === 'floor')!;
  assert.equal(floor.floorMaterial, 'parkett');
  assert.equal(floor.herringbone, true);
  assert.ok(p.rows.some((r) => r.kind === 'walls' && r.hex === '#D3CDBE'));
  assert.ok(p.rows.some((r) => r.kind === 'ceiling'));
  assert.deepEqual(p.questions, []);
});

test('one surface seen in two lights is the mean colour, not two colours', () => {
  assert.equal(meanHex(['#000000', '#FFFFFF']), '#808080');
  assert.equal(meanHex([null, 'nope']), null);
});

test('one photo\'s passing doubt does not ask the room', () => {
  const unsure = answer({ room: { planRoom: 'Rum 2', alternatives: ['RUM 3'], use: '', why: '' } });
  assert.equal(proposeRoom([unsure, answer(), answer()], {}, ROOMS).questions.length, 0);
});

test('two rooms that look alike ask which, the likeliest first', () => {
  const kid = answer({ room: { planRoom: 'Rum 5', alternatives: ['Rum 1', 'RUM 3'], use: 'barnrum', why: '' } });
  const p = proposeRoom([kid, kid], {}, ROOMS);
  const q = p.questions.find((x) => x.kind === 'room')!;
  assert.deepEqual(q.options.map((o) => o.value), ['Rum 5', 'Rum 1', 'RUM 3']);
});

test('a name not in the plan is never offered as a room', () => {
  const p = proposeRoom([answer({ room: { planRoom: 'Gästrum', alternatives: ['Vind'], use: '', why: '' } })], {}, ROOMS);
  assert.equal(p.planRoom, null);
  assert.deepEqual(p.questions[0].options.map((o) => o.value), ROOMS);
});

test('a near-white the photos are unsure of asks white or off-white', () => {
  const p = proposeRoom([answer({ cabinetFronts: { color: c('#EEEBE3', 'bruten vit', 'guess') } })], {}, ROOMS);
  const q = p.questions.find((x) => x.rowId === 'fronts')!;
  assert.equal(q.options[0].value, OFF_WHITE);
  // A sure white or a dark guess is not asked.
  assert.equal(proposeRoom([answer({ cabinetFronts: { color: c('#EEEBE3', 'vit', 'sure') } })], {}, ROOMS).questions.length, 0);
  assert.equal(proposeRoom([answer({ cabinetFronts: { color: c('#2F5D4E', 'grön', 'guess') } })], {}, ROOMS).questions.length, 0);
});

test('a bed in three photos is one bed; one already drawn is not added again', () => {
  const bed = { label: 'dubbelsäng', libraryId: 'furniture_bed_double' as const, count: 1, keep: 'twin' as const };
  const p = proposeRoom([answer({ items: [bed] }), answer({ items: [bed] }), answer({ items: [bed] })], {}, ROOMS);
  const row = p.rows.find((r) => r.libraryId === 'furniture_bed_double')!;
  assert.equal(row.count, 1);
  assert.equal(row.keep, true);
  const drawn = proposeRoom([answer({ items: [bed] })], { furniture_bed_double: 1 }, ROOMS);
  assert.deepEqual(drawn.alreadyDrawn, [{ libraryId: 'furniture_bed_double', count: 1 }]);
  assert.equal(rowsToApply(drawn.rows).some((r) => r.kind === 'item'), false);
});

test('clutter and what the library lacks stay out; fixtures go to the desktop', () => {
  const p = proposeRoom(
    [answer({
      items: [
        { label: 'flyttkartong', libraryId: 'none', count: 4, keep: 'clutter' },
        { label: 'tv på väggen', libraryId: 'none', count: 1, keep: 'twin' },
        { label: 'tvättmaskin', libraryId: 'plumbing_washing_machine', count: 1, keep: 'twin' },
        { label: 'gitarr', libraryId: 'furniture_chair', count: 1, keep: 'ask' },
      ],
    })],
    {},
    ROOMS,
  );
  const items = p.rows.filter((r) => r.kind === 'item');
  assert.deepEqual(items.map((r) => r.libraryId), ['furniture_chair']);
  assert.deepEqual(p.forDesktop, [{ libraryId: 'plumbing_washing_machine', count: 1 }]);
  // "Ask" things start unticked: the owner says if they belong.
  assert.equal(items[0].keep, false);
  assert.deepEqual(rowsToApply(p.rows).filter((r) => r.kind === 'item'), []);
});

test('the old library\'s words mean the new one\'s, so a sofa is not two rows', () => {
  const p = proposeRoom([answer({ items: [
    { label: 'soffa', libraryId: 'sofa_3seat', count: 1, keep: 'twin' },
    { label: 'soffa', libraryId: 'furniture_sofa_3', count: 1, keep: 'twin' },
  ] })], {}, ROOMS);
  assert.deepEqual(p.rows.filter((r) => r.kind === 'item').map((r) => r.libraryId), ['furniture_sofa_3']);
});

test('a half-tiled wall gives the paint above the tiles', () => {
  const p = proposeRoom([answer({ walls: { finish: 'mosaic', height: 'half', color: c('#D6C9B2', 'beige'), aboveColor: c('#F1F0EC', 'vit') } })], {}, ROOMS);
  assert.equal(p.rows.find((r) => r.kind === 'walls')!.hex, '#F1F0EC');
});

test('mosaic to the ceiling is a band on the walls, with no paint to propose', () => {
  const p = proposeRoom([answer({ walls: { finish: 'mosaic', height: 'full', color: c('#D6C9B2', 'beige'), aboveColor: null } })], {}, ROOMS);
  const tiles = p.rows.find((r) => r.kind === 'tiles')!;
  assert.equal(tiles.bandMaterial, 'mosaic');
  assert.equal(tiles.bandFull, true);
  assert.equal(p.rows.some((r) => r.kind === 'walls'), false);
});

test('half-height tiles keep the paint above as its own row', () => {
  const p = proposeRoom([answer({ walls: { finish: 'tile', height: 'half', color: c('#FFFFFF', 'vit'), aboveColor: c('#EDE6D6', 'benvit') } })], {}, ROOMS);
  assert.equal(p.rows.find((r) => r.kind === 'tiles')!.bandFull, false);
  assert.equal(p.rows.find((r) => r.kind === 'walls')!.hex, '#EDE6D6');
});

test('a glass partition seen in two photos is one; doors and passages are not proposed', () => {
  const seen = { connections: [
    { toRoom: 'Rum 1', kind: 'glass_partition' as const, where: 'till höger' },
    { toRoom: 'Rum 1', kind: 'door' as const, where: 'rakt fram' },
    { toRoom: 'okänt', kind: 'balcony_door' as const, where: 'i fönstret' },
  ] };
  const p = proposeRoom([answer(seen), answer(seen)], {}, ROOMS);
  assert.deepEqual(p.connections.map((c) => [c.kind, c.toRoom, c.photo]), [['glass_partition', 'Rum 1', 0], ['balcony_door', null, 0]]);
});

test('the corrections say where the model missed, by kind, without any text', () => {
  const proposed = proposeRoom([answer({ items: [{ label: 'säng', libraryId: 'furniture_bed_double', count: 1, keep: 'twin' }] })], {}, ROOMS).rows;
  const final = proposed
    .filter((r) => r.kind !== 'ceiling')
    .map((r) => (r.kind === 'walls' ? { ...r, changed: true } : r.kind === 'item' ? { ...r, keep: false } : r))
    .concat({ id: 'added:x', kind: 'item', label: '', libraryId: 'furniture_desk', count: 1, hex: null, colorName: null, keep: true, addedByUser: true });
  const c = corrections(proposed, final);
  assert.deepEqual(c.kept, { floor: 1 });
  assert.deepEqual(c.changed, { walls: 1 });
  assert.deepEqual(c.unticked, { item: 1 });
  assert.deepEqual(c.removed, { ceiling: 1 });
  assert.deepEqual(c.added, ['furniture_desk']);
});

test('a question shows the photo where the thing is, not the room\'s first photo', () => {
  const noFronts = answer();
  const withFronts = answer({ cabinetFronts: { color: c('#EEEBE3', 'bruten vit', 'guess') } });
  const p = proposeRoom([noFronts, noFronts, withFronts], {}, ROOMS);
  assert.equal(p.questions.find((q) => q.rowId === 'fronts')!.photo, 2);
});

test('the same mosaic on floor and walls is one colour with one name, not two shades', () => {
  const bath = answer({
    floor: { material: 'mosaic', pattern: 'mosaic', color: c('#CDBBA5', 'gråbeige'), certainty: 'sure' },
    walls: { finish: 'mosaic', height: 'full', color: c('#D8C8B0', 'varm gråbeige'), aboveColor: null },
  });
  const p = proposeRoom([bath], {}, ROOMS);
  const floor = p.rows.find((r) => r.kind === 'floor')!;
  const band = p.rows.find((r) => r.kind === 'tiles')!;
  assert.equal(floor.hex, band.hex);
  assert.equal(floor.colorName, 'varm gråbeige');
  assert.equal(band.colorName, 'varm gråbeige');
});

test('a floor and walls of different tiles, or far apart in colour, keep their own colours', () => {
  const dark = answer({
    floor: { material: 'mosaic', pattern: 'mosaic', color: c('#3A3A3A', 'antracit'), certainty: 'sure' },
    walls: { finish: 'mosaic', height: 'full', color: c('#F2F0EA', 'vit'), aboveColor: null },
  });
  const p = proposeRoom([dark], {}, ROOMS);
  assert.notEqual(p.rows.find((r) => r.kind === 'floor')!.hex, p.rows.find((r) => r.kind === 'tiles')!.hex);
  const wood = proposeRoom([answer({ walls: { finish: 'tile', height: 'half', color: c('#C49A66', 'ek'), aboveColor: c('#F6F4EF') } })], {}, ROOMS);
  assert.equal(wood.rows.find((r) => r.kind === 'floor')!.colorName, 'ek');
  assert.equal(wood.rows.find((r) => r.kind === 'tiles')!.hex, '#C49A66');
});

test('the colours offered on Ändra are this room\'s, its own sort of surface first, alike ones as one, at most six', () => {
  const beiges = ['#D8CCB8', '#DACEBA', '#D6CAB6', '#DDD0BC'].map((hex, i) => answer({ walls: { finish: 'paint', height: 'unknown', color: c(hex, `beige ${i}`), aboveColor: null } }));
  const hall = answer({ room: { planRoom: 'Rum 1', alternatives: [], use: '', why: '' }, walls: { finish: 'paint', height: 'unknown', color: c('#2E4A3A', 'mörkgrön'), aboveColor: null } });
  const seen = seenColors([...beiges, hall], { room: 'Rum 2', kind: 'floor' });
  assert.equal(seen[0].hex, '#C49A66', 'the floor\'s own colour first');
  assert.equal(seen.filter((x) => x.name.startsWith('Beige')).length, 1, 'four near-alike beiges are one');
  assert.ok(!seen.some((x) => x.hex === '#2E4A3A'), 'another room\'s wall is not offered');
  const many = ['#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#00FFFF', '#FF00FF', '#000000', '#FFFFFF'].map((hex) => answer({ walls: { finish: 'paint', height: 'unknown', color: c(hex, hex), aboveColor: null } }));
  assert.equal(seenColors(many, { room: 'Rum 2', kind: 'walls' }).length, 6);
});

test('a room no photo was read in still gets the photos\' colours', () => {
  assert.ok(seenColors([answer()], { room: 'Rum 9', kind: 'walls' }).length > 0);
});

test('the model\'s parenthesis is material, not colour, and leaves the name', () => {
  assert.equal(colorWord('ljus gråbeige (tvättad/sågad furu)'), 'Ljus gråbeige');
  const p = proposeRoom([answer({ floor: { material: 'wood_parquet', pattern: 'straight', color: c('#C49A66', 'ljus ek (oljad)'), certainty: 'sure' } })], {}, ROOMS);
  assert.equal(p.rows.find((r) => r.kind === 'floor')!.colorName, 'ljus ek');
});

test('a photo being read says its room, floor and first things; a photo of no plan room says only what it saw', () => {
  const kitchen = answer({ walls: { finish: 'tile', height: 'half', color: c('#FFFFFF'), aboveColor: null }, items: [{ label: 'Spis', libraryId: 'none', count: 1, keep: 'twin' }, { label: 'spis', libraryId: 'none', count: 1, keep: 'twin' }] } as Partial<RoomPhotoAnswer>);
  assert.deepEqual(photoSeen(kitchen, ROOMS), { room: 'Rum 2', floor: 'parkett', wallTiles: 'tile', things: ['spis'] });
  const facade = answer({ room: { planRoom: 'okänt', alternatives: [], use: '', why: '' } });
  assert.deepEqual(photoSeen(facade, ROOMS), { room: null, floor: null, wallTiles: null, things: [] });
});

test('a fixture the plan has under a near name is there already; two names for one shower are one shower (Gotlandsgatan 13 dec)', () => {
  const p = proposeRoom(
    [answer({
      items: [
        { label: 'vägghängd wc', libraryId: 'plumbing_toilet_wall_hung', count: 1, keep: 'twin' },
        { label: 'takdusch', libraryId: 'plumbing_rain_shower', count: 1, keep: 'twin' },
        { label: 'duschset', libraryId: 'plumbing_shower_set', count: 1, keep: 'twin' },
        { label: 'element', libraryId: 'hvac_radiator', count: 1, keep: 'twin' },
      ],
    })],
    { plumbing_toilet: 1 },
    ROOMS,
  );
  assert.deepEqual(p.alreadyDrawn.map((t) => t.libraryId), ['plumbing_toilet_wall_hung']);
  assert.deepEqual(p.forDesktop, [
    { libraryId: 'plumbing_rain_shower', count: 1 },
    { libraryId: 'hvac_radiator', count: 1 },
  ]);
});

test('a thing\'s row carries the colour the reading named for it, and none when it named none (kort furniture-colour-from-photos)', () => {
  const p = proposeRoom(
    [answer({
      items: [
        { label: 'runt matbord i teak', libraryId: 'furniture_dining_table', count: 1, keep: 'twin', standsIn: 'here' },
        { label: 'dubbelsäng', libraryId: 'furniture_bed_double', count: 1, keep: 'twin', standsIn: 'here' },
      ],
    })],
    {},
    ROOMS,
  );
  const row = (id: string) => p.rows.find((r) => r.libraryId === id)!;
  assert.equal(row('furniture_dining_table').colorName, 'teak');
  assert.match(row('furniture_dining_table').hex ?? '', /^#[0-9a-f]{6}$/);
  assert.equal(row('furniture_bed_double').hex, null);
});

test('the reading\'s own colour for a thing wins over a colour word in its label', () => {
  const p = proposeRoom(
    [answer({ items: [{ label: 'grå soffa', libraryId: 'furniture_sofa_3', count: 1, keep: 'twin', standsIn: 'here', color: { hex: '#cbbfa8', name: 'havrebeige', certainty: 'sure' } }] })],
    {},
    ROOMS,
  );
  const row = p.rows.find((r) => r.libraryId === 'furniture_sofa_3')!;
  assert.equal(row.hex, '#cbbfa8');
  assert.equal(row.colorName, 'havrebeige');
});
