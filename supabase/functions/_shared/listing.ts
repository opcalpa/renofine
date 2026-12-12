/**
 * A listing page read for Lägg in (BACKLOG listing-link-to-plan-2026-12-11): the pictures it shows, each once
 * in its largest size, and the few facts the import asks for (name, living area, rooms, ceiling height).
 * Pure text in, plain data out: no site has its own reader, so a new broker's page needs no new code.
 * Shared by the edge function (Deno) and the unit tests (Node): no platform APIs here.
 */

export interface ListingFacts {
  /** What the home is called on the page: the street address when the page leads with it. */
  title: string | null;
  areaM2: number | null;
  rooms: number | null;
  ceilingMm: number | null;
}

export interface Listing extends ListingFacts {
  /** Absolute picture addresses in the page's order, one per picture. */
  images: string[];
}

const IMAGE_EXT = /\.(?:jpe?g|png|webp)(?=$|[?#])/i;
/** Pictures that are the site's own, never the home's. */
const SITE_OWN = /(?:logo|icon|favicon|sprite|avatar|placeholder|loader|spinner|flag|badge|emoji|profil|maklare|broker|agent|staff|medarbetare|personal)/i;

/** A public https address, or null: no other scheme, no login in the address, no port, no bare IP or local name. */
export function publicHttpsUrl(raw: unknown, base?: string): URL | null {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  let u: URL;
  try {
    u = new URL(raw.trim(), base);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  if (!host.includes('.') || host.includes(':') || /^[\d.]+$/.test(host) || host.startsWith('[')) return null;
  if (/(?:^|\.)(?:localhost|local|internal|lan|home|corp|intranet|test|invalid|example)$/.test(host)) return null;
  return u;
}

/**
 * An address no public page lives on: loopback, private, link-local (cloud metadata), carrier NAT, multicast and the
 * like, IPv4 or IPv6. A name that resolves to one is refused (kodgranskning 13 dec: 10-0-0-5.nip.io passed the name check).
 */
export function privateAddress(ip: string): boolean {
  const v4 = ip.match(/^(?:::ffff:)?(\d+)\.(\d+)\.(\d+)\.(\d+)$/i);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
  }
  const h = ip.toLowerCase();
  return h === '::' || h === '::1' || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || /^ff/.test(h) || h.startsWith('64:ff9b:') || h.startsWith('2001:db8');
}

/** What reads as a web address in pasted text: the first https link, also without the scheme. */
export function linkIn(text: string): string | null {
  const m = text.trim().match(/^(?:https?:\/\/)?(?:[\p{L}\d-]+\.)+\p{L}{2,}(?:\/\S*)?$/u);
  if (!m || /\s/.test(text.trim())) return null;
  return /^https?:\/\//i.test(m[0]) ? m[0].replace(/^http:/i, 'https:') : `https://${m[0]}`;
}

/** Whether robots.txt lets every reader ("User-agent: *") fetch the path. The longest matching rule wins. */
export function robotsAllows(robots: string, path: string): boolean {
  let applies = false;
  let lastWasAgent = false;
  let best = { length: -1, allow: true };
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === 'user-agent') {
      applies = lastWasAgent ? applies || value === '*' : value === '*';
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!applies || (key !== 'disallow' && key !== 'allow') || !value) continue;
    const rule = new RegExp('^' + value.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (rule.test(path) && value.length > best.length) best = { length: value.length, allow: key === 'allow' };
  }
  return best.allow;
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));

/**
 * The width a picture address says it has, and the address without that size: the same picture in several
 * sizes shares the second. Only shapes that are sizes ("400_name", "name-800x600", "/w1200/", "?w=800"):
 * a running number ("IMG_1023") is the picture's name, never a size.
 */
export function sizeOf(url: string): { key: string; width: number } {
  let width = 0;
  const take = (w: string) => {
    width = Math.max(width, Number(w));
    return '';
  };
  const [path, query = ''] = url.split('?');
  const key = path
    .replace(/(?<=\/)(\d{3,4})_(?=[^/]+$)/, (_, w) => take(w) + '')
    .replace(/[-_](\d{2,4})x\d{2,4}(?=\.\w+$)/, (_, w) => take(w))
    .replace(/[-_](\d{3,4})w(?=\.\w+$)/, (_, w) => take(w))
    .replace(/\/(\d{3,4})x\d{3,4}(?=\/)/, (_, w) => take(w))
    .replace(/\/w_?(\d{3,4})(?=\/)/, (_, w) => take(w));
  const q = query.match(/(?:^|&)(?:w|width)=(\d{2,4})(?:&|$)/);
  if (q) width = Math.max(width, Number(q[1]));
  // The query is part of the picture unless it only says the size.
  const rest = query.replace(/(?:^|&)(?:w|width|h|height|q|quality|fit|auto|fm|format|dpr)=[^&]*/g, '');
  return { key: rest ? `${key}?${rest}` : key, width };
}

/** The largest size we take of one picture: enough for the reading, no poster-sized originals. */
const WIDEST = 2600;

function pictures(html: string, pageUrl: string): string[] {
  const text = html.replace(/\\\//g, '/').replace(/\\u002[fF]/g, '/').replace(/\\u0026/g, '&');
  const found: string[] = [];
  const add = (raw: string) => {
    const u = publicHttpsUrl(decode(raw), pageUrl);
    if (u) found.push(u.toString());
  };
  // Anything that reads as a picture's address, wherever it stands (attributes, JSON in scripts, styles).
  for (const m of text.matchAll(/(?:https?:)?\/\/[^\s"'<>()\\,]+?\.(?:jpe?g|png|webp)(?:\?[^\s"'<>()\\,]*)?/gi)) add(m[0].startsWith('//') ? `https:${m[0]}` : m[0]);
  // Pictures named without an ending, and relative ones: what an <img> or <source> points at.
  for (const tag of text.matchAll(/<(?:img|source)\b[^>]*>/gi)) {
    for (const a of tag[0].matchAll(/\b(?:src|data-src|data-lazy|data-original|data-lazy-src)\s*=\s*["']([^"']+)["']/gi)) add(a[1]);
    for (const a of tag[0].matchAll(/\b(?:srcset|data-srcset)\s*=\s*["']([^"']+)["']/gi)) for (const part of a[1].split(',')) add(part.trim().split(/\s+/)[0]);
  }
  for (const m of text.matchAll(/<meta\b[^>]*property=["']og:image(?::secure_url)?["'][^>]*>/gi)) {
    const c = m[0].match(/content=["']([^"']+)["']/i);
    if (c) add(c[1]);
  }

  const groups = new Map<string, { url: string; width: number }[]>();
  for (const url of found) {
    const u = new URL(url);
    if (/\.(?:svg|gif|ico)(?:$|\?)/i.test(u.pathname) || SITE_OWN.test(u.pathname)) continue;
    if (!IMAGE_EXT.test(u.pathname) && !/image|img|photo|media|bild/i.test(url)) continue;
    const { key, width } = sizeOf(url);
    const g = groups.get(key) ?? [];
    if (!g.some((v) => v.url === url)) g.push({ url, width });
    groups.set(key, g);
  }
  const each = [...groups.values()].map((sizes) => {
    const fits = sizes.filter((s) => s.width <= WIDEST);
    return (fits.length ? fits : sizes).reduce((a, b) => (b.width > a.width ? b : a)).url;
  });
  // A listing keeps its pictures in one folder. When one folder holds nearly all of them, the strays are the
  // site's own (the broker's portrait, an office): left out, unless the address says it is the floor plan.
  const folder = (url: string) => url.slice(0, url.lastIndexOf('/'));
  const count = new Map<string, number>();
  for (const url of each) count.set(folder(url), (count.get(folder(url)) ?? 0) + 1);
  const [home, n] = [...count.entries()].reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0]);
  return n >= 8 && n >= each.length * 0.7 ? each.filter((url) => folder(url) === home || /plan|ritning/i.test(url)) : each;
}

const number = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));

/** The page as the words a visitor reads. */
export function visibleText(html: string): string {
  return decode(html.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, '\n'))
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

function fromJsonLd(html: string): Partial<ListingFacts> {
  const out: Partial<ListingFacts> = {};
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    const o = node as Record<string, unknown>;
    const size = o.floorSize as Record<string, unknown> | number | string | undefined;
    const sizeValue = typeof size === 'object' && size ? size.value : size;
    if (out.areaM2 == null && sizeValue != null && Number.isFinite(number(String(sizeValue)))) out.areaM2 = number(String(sizeValue));
    const rooms = typeof o.numberOfRooms === 'object' && o.numberOfRooms ? (o.numberOfRooms as Record<string, unknown>).value : o.numberOfRooms;
    if (out.rooms == null && rooms != null && Number.isFinite(number(String(rooms)))) out.rooms = number(String(rooms));
    const street = (o.address as Record<string, unknown> | undefined)?.streetAddress;
    if (!out.title && typeof street === 'string' && street.trim()) out.title = street.trim();
    Object.values(o).forEach(walk);
  };
  for (const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1]));
    } catch {
      // A broken block says nothing; the words on the page still do.
    }
  }
  return out;
}

const inRange = (v: number | null | undefined, lo: number, hi: number) => (v != null && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

export function listingFacts(html: string): ListingFacts {
  const text = visibleText(html);
  const ld = fromJsonLd(html);

  const meta = (name: string) => html.match(new RegExp(`<meta\\b[^>]*(?:property|name)=["']${name}["'][^>]*content=["']([^"']+)["']`, 'i'))?.[1];
  const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, ' ');
  const titleTag = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  // A street address ("Gotlandsgatan 71") beats a selling headline: the first line of the page that is one.
  const street = text.split('\n').find((l) => /^\p{Lu}[\p{L} .'-]{2,40} \d{1,4}(?: ?[A-Za-z])?(?:,|$)/u.test(l) && l.length < 80);
  const rawTitle = ld.title ?? street ?? meta('og:title') ?? h1 ?? titleTag ?? null;
  const title = rawTitle ? decode(rawTitle).split(/[,|–—]| - /)[0].replace(/\s+/g, ' ').trim().slice(0, 60) || null : null;

  const AREA = /(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:kvm|m²|m2)(?![\p{L}\d])/giu;
  const labelled = text.match(/bo(?:stads)?area\D{0,20}?(\d{1,3}(?:[.,]\d{1,2})?)/i)?.[1];
  const firstArea = [...text.matchAll(AREA)].map((m) => number(m[1])).find((v) => v >= 15 && v <= 400);
  const areaM2 = inRange(ld.areaM2, 10, 1000) ?? inRange(labelled ? number(labelled) : null, 10, 1000) ?? firstArea ?? null;

  const roomsText = text.match(/(\d{1,2}(?:[.,]5)?)\s*(?:rok\b|rum\b(?! och kök)|rum och kök)/i)?.[1];
  const rooms = inRange(ld.rooms, 1, 20) ?? inRange(roomsText ? number(roomsText) : null, 1, 20);

  const ceiling = text.match(/takhöjd\D{0,30}?(\d(?:[.,]\d{1,2})?)\s*(?:m\b|meter)/i)?.[1];
  const ceilingCm = text.match(/takhöjd\D{0,30}?(\d{3})\s*cm/i)?.[1];
  const ceilingMm = inRange(ceiling ? Math.round(number(ceiling) * 1000) : ceilingCm ? Number(ceilingCm) * 10 : null, 2000, 6000);

  return { title, areaM2, rooms, ceilingMm };
}

export function parseListing(html: string, pageUrl: string): Listing {
  return { ...listingFacts(html), images: pictures(html, pageUrl) };
}
