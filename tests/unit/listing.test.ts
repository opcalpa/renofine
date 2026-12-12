/**
 * Lägg in from a link (BACKLOG listing-link-to-plan-2026-12-11): what a listing page gives, read without a
 * reader per site; which addresses may be fetched at all; and which picture is the floor plan.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkIn, listingFacts, parseListing, publicHttpsUrl, robotsAllows, sizeOf, privateAddress } from '../../supabase/functions/_shared/listing';
import { looksLikePlan, pictureTone } from '../../src/components/floormap/import/planPicture';

const PAGE = 'https://maklare.example.se/bostad/storgatan-5';
const CDN = 'https://bilder.maklarcdn.se/objekt/abc123';
const picture = (id: string, ext = 'jpg') => [400, 1200, 2048].map((w) => `<a href="${CDN}/${w}_${id}.${ext}"><img src="${CDN}/${w}_${id}.${ext}"></a>`).join('');
const html = `<!doctype html><html><head><title>
  Storgatan 5, Vasastan | Mäklaren</title></head><body>
  <img src="/img/logo.png"><img src="https://maklare.example.se/img/staff/anna-hemsida.jpg">
  <h1>Ljus tvåa med &amp; utan balkong!</h1>
  <div>Storgatan 5</div><div>Vasastan</div><span>2 rok</span><span>58,5 kvm</span><span>4 950 000 kr</span>
  <p>Takhöjden om 2.85 m ger rymd. Avgift 3 200 kr. Tomten är 1 200 kvm stor.</p>
  ${['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8'].map((id) => picture(id)).join('')}${picture('plan9', 'png')}
  <script>var x = {"img":"https:\\/\\/bilder.maklarcdn.se\\/objekt\\/abc123\\/2048_a1.jpg"}</script></body></html>`;

test('a listing page: the address, the living area, the rooms and the ceiling height as the page writes them', () => {
  assert.deepEqual(listingFacts(html), { title: 'Storgatan 5', areaM2: 58.5, rooms: 2, ceilingMm: 2850 });
});

test('every picture once, in its largest size, in the page\'s order; the site\'s own pictures left out', () => {
  const { images } = parseListing(html, PAGE);
  assert.equal(images.length, 9);
  assert.ok(images.every((u) => u.startsWith(`${CDN}/2048_`)), images.join('\n'));
  assert.equal(images[8], `${CDN}/2048_plan9.png`);
});

test('JSON-LD wins over the words when the page has it', () => {
  const ld = `<script type="application/ld+json">{"@type":"Apartment","floorSize":{"value":"71"},"numberOfRooms":3,"address":{"streetAddress":"Ringvägen 12"}}</script><p>45 kvm förråd</p>`;
  assert.deepEqual(listingFacts(ld), { title: 'Ringvägen 12', areaM2: 71, rooms: 3, ceilingMm: null });
});

test('a size in an address is told from a running number', () => {
  assert.deepEqual(sizeOf('https://a.se/x/400_abc.jpg'), { key: 'https://a.se/x/abc.jpg', width: 400 });
  assert.deepEqual(sizeOf('https://a.se/x/abc-800x600.jpg'), { key: 'https://a.se/x/abc.jpg', width: 800 });
  assert.deepEqual(sizeOf('https://a.se/x/abc.jpg?w=1200&q=80'), { key: 'https://a.se/x/abc.jpg', width: 1200 });
  assert.equal(sizeOf('https://a.se/x/IMG_1023.jpg').key, 'https://a.se/x/IMG_1023.jpg');
  assert.notEqual(sizeOf('https://a.se/i?id=7&w=400').key, sizeOf('https://a.se/i?id=8&w=400').key);
});

test('only a public https address is fetched: no other scheme, port, login, bare IP or local name', () => {
  for (const bad of ['http://a.se/', 'https://127.0.0.1/x', 'https://[::1]/', 'https://localhost/', 'https://db.internal/', 'https://a.se:8443/', 'https://u:p@a.se/', 'file:///etc/passwd', 'https://169.254.169.254/latest', 'ftp://a.se/x', 'javascript:alert(1)', 42])
    assert.equal(publicHttpsUrl(bad), null, String(bad));
  assert.equal(publicHttpsUrl('https://tradition.se/bostad/x')?.hostname, 'tradition.se');
  assert.equal(publicHttpsUrl('/img/a.jpg', PAGE)?.toString(), 'https://maklare.example.se/img/a.jpg');
  assert.equal(publicHttpsUrl('//10.0.0.1/a.jpg', PAGE), null);
});

test('a site that says no gets no: robots.txt for every reader, the longest rule wins', () => {
  assert.equal(robotsAllows('User-agent: *\nDisallow:', '/bostad/x'), true);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /', '/bostad/x'), false);
  assert.equal(robotsAllows('User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /intern', '/bostad/x'), true);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /bostad\nAllow: /bostad/oppen', '/bostad/oppen/1'), true);
  assert.equal(robotsAllows('User-agent: a\nUser-agent: *\nDisallow: /*.pdf$', '/x/plan.pdf'), false);
  assert.equal(robotsAllows('', '/x'), true);
});

test('pasted text is a link only when it is nothing but one', () => {
  assert.equal(linkIn(' https://tradition.se/bostad/x '), 'https://tradition.se/bostad/x');
  assert.equal(linkIn('tradition.se/bostad/x'), 'https://tradition.se/bostad/x');
  assert.equal(linkIn('http://a.se/x'), 'https://a.se/x');
  assert.equal(linkIn('se https://a.se/x'), null);
  assert.equal(linkIn('Gotlandsgatan 71'), null);
  assert.equal(linkIn('kök'), null);
});

/** A picture of n pixels, filled by share: [r, g, b, share] … */
function pixels(n: number, parts: [number, number, number, number][]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(n * 4).fill(255);
  let i = 0;
  for (const [r, g, b, share] of parts) for (let k = 0; k < Math.round(n * share) && i < n; k++, i++) out.set([r, g, b, 255], i * 4);
  return out;
}

test('a drawing is a few flat tones, a photo is hundreds of shades', () => {
  // Measured 11 dec at 200 px: broker plans 86–99 % in three tones, the photos of Gotlandsgatan 71 at most 47 %.
  assert.equal(looksLikePlan(pictureTone(pixels(1000, [[255, 255, 255, 0.89], [10, 10, 10, 0.06], [150, 150, 150, 0.05]]))), true, 'black on white');
  assert.equal(looksLikePlan(pictureTone(pixels(1000, [[206, 206, 206, 0.57], [255, 255, 255, 0.3], [20, 20, 20, 0.06], [120, 120, 120, 0.07]]))), true, 'a grey floor tone');
  const shades = Array.from({ length: 40 }, (_, i): [number, number, number, number] => [40 + i * 5, 30 + i * 5, 20 + i * 4, 0.025]);
  assert.equal(looksLikePlan(pictureTone(pixels(1000, shades))), false, 'a photo');
  const door = Array.from({ length: 20 }, (_, i): [number, number, number, number] => [150 + i * 4, 140 + i * 4, 120 + i * 4, 0.01]);
  assert.equal(looksLikePlan(pictureTone(pixels(1000, [[232, 226, 214, 0.5], [224, 218, 206, 0.2], [216, 210, 198, 0.1], ...door]))), false, 'a close-up of a white door');
  const colourPlan = Array.from({ length: 40 }, (_, i): [number, number, number, number] => [200 - i * 3, 170 - i * 2, 90 + i, 0.01]);
  assert.equal(looksLikePlan(pictureTone(pixels(1000, [[255, 255, 255, 0.6], ...colourPlan]))), true, 'drawn in colour on a white sheet');
  assert.equal(looksLikePlan(pictureTone(pixels(1000, [[255, 255, 255, 1]]))), false, 'an empty sheet is not a drawing');
  const seeThrough = new Uint8ClampedArray(4000).fill(0);
  for (let i = 0; i < 60; i++) seeThrough.set([0, 0, 0, 255], i * 4);
  assert.equal(looksLikePlan(pictureTone(seeThrough)), true, 'a see-through PNG with black lines');
});

test('a name that resolves into a private network is no public page', () => {
  for (const ip of ['10.0.0.5', '127.0.0.1', '169.254.169.254', '172.16.3.4', '192.168.1.1', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) {
    assert.equal(privateAddress(ip), true, ip);
  }
  for (const ip of ['151.101.1.1', '8.8.8.8', '172.32.0.1', '2a04:4e42::1']) assert.equal(privateAddress(ip), false, ip);
});
