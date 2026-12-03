/**
 * PDF import, floor layer: the hatch taken out before the walls are read lands
 * on the rooms as floor facts. A hatch over most of a room is the room's floor,
 * a smaller one a zone; a tone framing a hatch is a zone with a hole; a legend
 * swatch with readable words overrides the pattern's default meaning.
 * Page units, 1:20 (1 pt = 7.06 mm).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeHatching } from '@/lib/vectorPlan/hatch';
import { bridgeHoles, factsFromWords, landFloorLayer } from '@/lib/vectorPlan/floorLayer';
import type { FillRing, PageLines, Segment } from '@/lib/vectorPlan/segments';

const MM = (25.4 / 72) * 20;
const seg = (x1: number, y1: number, x2: number, y2: number): Segment => ({ x1, y1, x2, y2, layer: '' });
const page = (segments: Segment[], fills: FillRing[] = []): PageLines => ({ segments, arcs: [], fills, width: 2000, height: 1400 });
const room = (x1: number, y1: number, x2: number, y2: number) => ({
  points: [{ x: x1 * MM, y: y1 * MM }, { x: x2 * MM, y: y1 * MM }, { x: x2 * MM, y: y2 * MM }, { x: x1 * MM, y: y2 * MM }],
});
const box = (x1: number, y1: number, x2: number, y2: number) => [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }];

function dots(x1: number, y1: number, x2: number, y2: number): Segment[] {
  const out: Segment[] = [];
  for (let x = x1; x < x2; x += 6) {
    for (let y = y1; y < y2; y += 6) {
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * 2 * Math.PI, b = ((k + 1) / 14) * 2 * Math.PI;
        out.push({ ...seg(x + 0.35 * Math.cos(a), y + 0.35 * Math.sin(a), x + 0.35 * Math.cos(b), y + 0.35 * Math.sin(b)), loop: { w: 0.7, h: 0.7 } });
      }
    }
  }
  return out;
}

function herringbone(x1: number, y1: number, x2: number, y2: number): Segment[] {
  const out: Segment[] = [];
  for (let x = x1; x < x2 - 27; x += 18) for (let y = y1 + 27; y < y2; y += 18) out.push(seg(x, y, x + 27.5, y - 27.5), seg(x + 9, y - 27, x + 9 + 20, y - 7));
  return out;
}

/** A legend swatch below every test room: the sheet explains its patterns, so their conventions apply. */
const LEGEND = () => herringbone(1400, 1100, 1600, 1220);
const land = (lines: PageLines, rooms: ReturnType<typeof room>[], labels = [], legend = true) => {
  const { areas, grid } = removeHatching(legend ? { ...lines, segments: [...lines.segments, ...LEGEND()] } : lines);
  return landFloorLayer(areas, grid, rooms, MM, labels);
};

test('a carpet over the whole room is the room floor: carpet, new', () => {
  const [r] = land(page(dots(110, 110, 590, 490)), [room(100, 100, 600, 500)]);
  assert.equal(r.floor?.kind, 'dots');
  assert.equal(r.floor?.material, 'matta');
  assert.equal(r.floor?.state, 'new');
  assert.equal(r.zones.length, 0);
});

test('without a legend a pattern says what is drawn, never what happens to it (blind review 5 Nov)', () => {
  const [r] = land(page(herringbone(110, 110, 990, 490)), [room(100, 100, 1000, 500)], [], false);
  assert.equal(r.floor?.kind, 'herringbone');
  assert.equal(r.floor?.material, 'parkett');
  assert.equal(r.floor?.state, null);
});

test('without a legend a grey tone says nothing: no floor, no zone', () => {
  const tone: FillRing = { points: box(700, 110, 990, 490), color: '#808080' };
  const [wood, kitchen] = land(page(herringbone(110, 110, 690, 490), [tone]), [room(100, 100, 1000, 500), room(700, 100, 1000, 500)], [], false);
  assert.equal(wood.zones.length, 0);
  assert.equal(kitchen.floor, null);
});

test('two rooms, two floors: each room takes the hatch inside it', () => {
  const out = land(page([...dots(110, 110, 490, 490), ...herringbone(610, 110, 990, 490)]), [room(100, 100, 500, 500), room(600, 100, 1000, 500)]);
  assert.deepEqual(out.map((r) => r.floor?.kind), ['dots', 'herringbone']);
});

test('a grey tone in a third of a herringbone room is a zone, laid to match the wood', () => {
  const tone: FillRing = { points: box(700, 110, 990, 490), color: '#808080' };
  const [r] = land(page(herringbone(110, 110, 700, 490), [tone]), [room(100, 100, 1000, 500)]);
  assert.equal(r.floor?.kind, 'herringbone');
  assert.equal(r.zones.length, 1);
  assert.equal(r.zones[0].facts.kind, 'solid');
  assert.equal(r.zones[0].facts.state, 'newMatching');
  assert.equal(r.zones[0].facts.pattern, 'herringbone');
  const m2 = r.zones[0].areaMm2 / 1e6;
  assert.ok(Math.abs(m2 - (290 * 380 * MM * MM) / 1e6) < 0.5, `zone ${m2.toFixed(2)} m²`);
});

test('a tone framing a hatch is one zone with the hatch as its hole', () => {
  const frame: FillRing = { points: box(110, 110, 990, 490), holes: [box(200, 200, 900, 400)], color: '#808080' };
  const [r] = land(page(herringbone(200, 200, 900, 400), [frame]), [room(100, 100, 1000, 500)]);
  const zone = r.zones.find((z) => z.facts.kind === 'solid') ?? (r.floor?.kind === 'solid' ? null : undefined);
  assert.ok(zone !== undefined, 'the frame is found');
  if (zone) {
    const inner = { x: 550 * MM, y: 300 * MM };
    let inside = false;
    const p = zone.points;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      if (p[i].y > inner.y !== p[j].y > inner.y && inner.x < ((p[j].x - p[i].x) * (inner.y - p[i].y)) / (p[j].y - p[i].y) + p[i].x) inside = !inside;
    }
    assert.equal(inside, false, 'the herringbone in the middle is not part of the grey zone');
  }
});

test('a hatch drawn on under a grey frame is, as a zone, only the part that shows', () => {
  // The herringbone runs on under the frame (CAD draws the tone on top); the
  // room is mostly grey (the frame plus a grey end), so the wood is the zone.
  const frame: FillRing = { points: box(110, 110, 600, 490), holes: [box(200, 200, 500, 400)], color: '#808080' };
  const end: FillRing = { points: box(600, 110, 990, 490), color: '#808080' };
  const [r] = land(page(herringbone(110, 110, 600, 490), [frame, end]), [room(100, 100, 1000, 500)]);
  assert.equal(r.floor?.kind, 'solid');
  const wood = r.zones.find((z) => z.facts.kind === 'herringbone');
  assert.ok(wood, 'the wood in the middle is a zone');
  const m2 = wood.areaMm2 / 1e6, shows = (300 * 200 * MM * MM) / 1e6;
  assert.ok(Math.abs(m2 - shows) / shows < 0.15, `wood zone ${m2.toFixed(2)} m², ${shows.toFixed(2)} shows`);
});

test('a hatch under 0.3 m² is noise, not a zone', () => {
  const [r] = land(page([...herringbone(110, 110, 990, 490), ...dots(950, 450, 985, 485)]), [room(100, 100, 1000, 500)]);
  assert.equal(r.zones.length, 0);
});

test('a room without hatch has no floor', () => {
  const [r] = land(page(dots(1100, 600, 1400, 900)), [room(100, 100, 500, 500)]);
  assert.equal(r.floor, null);
  assert.equal(r.zones.length, 0);
});

test('legend words override the pattern: "existing parquet, keep" under a herringbone swatch', () => {
  const swatch = herringbone(1400, 1100, 1600, 1220);
  const labels = [{ text: 'existing parquet, keep', x: 1620, y: 1160 }];
  const { areas, grid } = removeHatching(page([...herringbone(110, 110, 990, 490), ...swatch]));
  const [r] = landFloorLayer(areas, grid, [room(100, 100, 1000, 500)], MM, labels);
  assert.equal(r.floor?.state, 'keep');
  assert.equal(r.floor?.material, 'parkett');
});

test('legend words, Swedish and English', () => {
  assert.deepEqual(factsFromWords('new flooring to match existing'), { state: 'newMatching' });
  assert.deepEqual(factsFromWords('existing flooring - sanding and refinish'), { state: 'refinish' });
  assert.deepEqual(factsFromWords('ny klinker'), { state: 'new', material: 'klinker' });
  assert.deepEqual(factsFromWords('Heltäckningsmatta'), { material: 'matta' });
  assert.equal(factsFromWords('SCALE 1:20'), null);
});

test('a hole bridged into one ring keeps the area and crosses nothing', () => {
  const ring = bridgeHoles(box(0, 0, 100, 100), [box(20, 20, 40, 40), box(60, 60, 80, 80)]);
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    a += p.x * q.y - q.x * p.y;
  }
  assert.equal(Math.abs(a) / 2, 100 * 100 - 2 * 20 * 20);
});

test('a long thin grey strip (a wall drawn as grey poché) is no floor', () => {
  const strip: FillRing = { points: box(110, 110, 990, 118), color: '#808080' };
  const { areas } = removeHatching(page([], [strip]));
  assert.equal(areas.filter((a) => a.kind === 'solid').length, 0);
});

test("a stroked grey outline stays among the lines (it may be a wall's poché); a pure fill's goes", () => {
  const stroked = [seg(100, 100, 400, 100), seg(400, 100, 400, 110), seg(400, 110, 100, 110), seg(100, 110, 100, 100)].map((s) => ({ ...s, tone: true as const }));
  const filled = [seg(100, 300, 400, 300), seg(400, 300, 400, 500), seg(400, 500, 100, 500), seg(100, 500, 100, 300)].map((s) => ({ ...s, tone: true as const, fillOnly: true as const }));
  const { lines } = removeHatching(page([...stroked, ...filled]));
  assert.equal(lines.segments.filter((s) => stroked.includes(s)).length, 4);
  assert.equal(lines.segments.filter((s) => filled.includes(s)).length, 0);
});

test('a zone says why it is there: a narrow matching strip is a patch, a wide one relaid, another hatch another floor', () => {
  const strip: FillRing = { points: box(500, 110, 540, 490), color: '#808080' };
  const wide: FillRing = { points: box(800, 110, 990, 490), color: '#808080' };
  const [r] = land(page([...herringbone(110, 110, 490, 490), ...herringbone(550, 110, 800, 300), ...dots(560, 320, 790, 490)], [strip, wide]), [room(100, 100, 1000, 500)]);
  const at = (x: number, y: number) => r.zones.find((z) => z.points.some((p) => Math.hypot(p.x - x * MM, p.y - y * MM) < 30 * MM));
  assert.equal(r.floor?.kind, 'herringbone');
  assert.equal(at(520, 110)?.why.reason, 'patch', `strip ${Math.round(40 * MM)} mm wide`);
  assert.equal(at(990, 110)?.why.reason, 'matching');
  assert.equal(r.zones.find((z) => z.facts.kind === 'dots')?.why.reason, 'differs');
});

test('a name written inside a zone is its place; a legend line is not', () => {
  const tone: FillRing = { points: box(700, 110, 990, 490), color: '#808080' };
  const [r] = land(page(herringbone(110, 110, 700, 490), [tone]), [room(100, 100, 1000, 500)], [
    { text: 'KÖK', x: 850, y: 300 },
    { text: 'carpet', x: 820, y: 200 },
  ] as never[]);
  assert.equal(r.zones[0].why.place, 'KÖK');
});

test('a hatch over a small part of a room is not its floor (a tile patch at a door, el-plan 19 Oct)', () => {
  // Carpet dots over 30 × 30 pt: the floor of the small room it fills, not of the large one whose corner it is (9 %).
  const [large, small] = land(page(dots(10, 10, 40, 40)), [room(0, 0, 100, 100), room(10, 10, 40, 40)]);
  assert.equal(small.floor?.kind, 'dots');
  assert.equal(large.floor, null);
});

test('a zone covering 90 % of the room or more becomes the room floor, never a zone over it (Rum 4, 26 nov)', async () => {
  const { promoteWholeRoomZone } = await import('@/lib/vectorPlan/floorLayer');
  const room = [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 2000, y: 2000 }, { x: 0, y: 2000 }];
  const facts = { material: 'klinker', pattern: 'tileGrid', state: 'new', kind: 'tiles' } as const;
  const zone = { points: room, facts, areaMm2: 3.8e6, widthMm: 2000, why: { reason: 'differs', place: null } } as const;
  const out = promoteWholeRoomZone({ floor: null, zones: [zone] } as never, room);
  assert.equal(out.floor?.material, 'klinker');
  assert.equal(out.zones.length, 0);
  const small = { ...zone, areaMm2: 1e6 };
  assert.equal(promoteWholeRoomZone({ floor: null, zones: [small] } as never, room).zones.length, 1);
});
