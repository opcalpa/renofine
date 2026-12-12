import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { checkRateLimit, rateLimitedBody } from '../_shared/rateLimit.ts';
import { verifiedCaller } from '../_shared/auth.ts';
import { parseListing, privateAddress, publicHttpsUrl, robotsAllows } from '../_shared/listing.ts';

/**
 * Lägg in, "klistra in länken till annonsen" (BACKLOG listing-link-to-plan-2026-12-11). Two questions:
 *
 *   { url }          → what the page shows: name, living area, rooms, ceiling height, and its pictures,
 *                      each with a signature. A link straight to a picture or a PDF answers with that one file.
 *   { image, sig }   → the bytes of one of those pictures (broker sites send no CORS headers, so the
 *                      browser cannot fetch them itself).
 *
 * What keeps this from being an open fetcher: a signed-in account (never a guest); public https addresses
 * only, checked again at every redirect; a site whose robots.txt says no gets no; and a picture is only
 * fetched when its address carries the signature THIS function gave THIS caller for it, so nobody can ask
 * for an address of their own choosing. Nothing is stored and no model is called here.
 */
const RATE_LIMIT_TIERS = { anon: 0, authenticated: 20, windowMinutes: 60 };
const IMAGE_TIERS = { anon: 0, authenticated: 600, windowMinutes: 60 };
const MAX_PAGE_BYTES = 4 * 1024 * 1024;
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_IMAGES = 60;
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 12_000;
// Says who is asking, so a site can tell us apart and say no.
const USER_AGENT = 'Mozilla/5.0 (compatible; RenofineLinkReader/1.0; +https://renofine.com)';

const ALLOWED_ORIGINS = ['http://localhost:5173', 'http://localhost:5002', 'http://localhost:3000', 'https://app.renofine.com', 'https://renofine.com'];

function getCorsHeaders(req: Request) {
  const origin = req.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}

/** Every address the name resolves to is public; a name that resolves to nothing is refused too. Checked at every hop. */
async function resolvesPublic(host: string): Promise<boolean> {
  const look = (type: 'A' | 'AAAA') => Deno.resolveDns(host, type).catch(() => [] as string[]);
  const ips = [...(await look('A')), ...(await look('AAAA'))];
  return ips.length > 0 && !ips.some(privateAddress);
}

async function fetchPublic(url: URL, accept: string): Promise<Response | null> {
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await resolvesPublic(current.hostname))) return null;
    const res = await fetch(current, {
      headers: { 'User-Agent': USER_AGENT, Accept: accept, 'Accept-Language': 'sv,en;q=0.8' },
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel();
      const next = publicHttpsUrl(res.headers.get('location') ?? '', current.toString());
      if (!next) return null;
      current = next;
      continue;
    }
    return res;
  }
  return null;
}

/** The body, or null when it is larger than the cap (read in pieces, so a huge file is dropped early). */
async function bodyWithin(res: Response, cap: number): Promise<Uint8Array | null> {
  if (Number(res.headers.get('content-length') ?? 0) > cap) {
    await res.body?.cancel();
    return null;
  }
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > cap) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

async function sign(userId: string, image: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`read-listing\n${userId}\n${image}`));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function robotsSayNo(url: URL): Promise<boolean> {
  try {
    const res = await fetchPublic(new URL('/robots.txt', url.origin), 'text/plain');
    if (!res?.ok) {
      await res?.body?.cancel();
      return false;
    }
    const bytes = await bodyWithin(res, 512 * 1024);
    return bytes ? !robotsAllows(new TextDecoder().decode(bytes), url.pathname + url.search) : false;
  } catch {
    return false;
  }
}

serve(async (req) => {
  const cors = getCorsHeaders(req);
  const json = { ...cors, 'Content-Type': 'application/json' };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { headers: json, status });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const caller = await verifiedCaller(req);
    if (!caller || caller.isAnonymous) return reply({ error: 'sign in first' }, 401);
    const { url, image, sig } = await req.json();

    if (typeof image === 'string') {
      const target = publicHttpsUrl(image);
      if (!target || typeof sig !== 'string' || sig !== (await sign(caller.userId, target.toString()))) return reply({ error: 'not a picture from a page you read' }, 403);
      const rl = await checkRateLimit(req, 'read-listing:image', IMAGE_TIERS, true);
      if (!rl.allowed) return reply(rateLimitedBody({}), 429);
      const res = await fetchPublic(target, 'image/*,application/pdf');
      const type = res?.headers.get('content-type')?.split(';')[0].trim() ?? '';
      if (!res?.ok || !(type.startsWith('image/') || type === 'application/pdf')) {
        await res?.body?.cancel();
        return reply({ error: 'refused' }, 502);
      }
      const bytes = await bodyWithin(res, MAX_FILE_BYTES);
      if (!bytes) return reply({ error: 'too large' }, 413);
      // As plain bytes: the Supabase client hands back a Blob only for octet-stream (an image type becomes text).
      // The browser tells what the file is from its first bytes.
      return new Response(bytes, { headers: { ...cors, 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' }, status: 200 });
    }

    const page = publicHttpsUrl(url);
    if (!page) return reply({ error: 'bad_url' }, 400);
    const rl = await checkRateLimit(req, 'read-listing', RATE_LIMIT_TIERS, true);
    if (!rl.allowed) return reply(rateLimitedBody({}), 429);
    if (await robotsSayNo(page)) return reply({ error: 'refused', why: 'robots' }, 200);

    const res = await fetchPublic(page, 'text/html,application/xhtml+xml,image/*,application/pdf');
    if (!res) return reply({ error: 'refused', why: 'redirect' }, 200);
    if (!res.ok) {
      await res.body?.cancel();
      return reply({ error: 'refused', why: String(res.status) }, 200);
    }
    const type = res.headers.get('content-type')?.split(';')[0].trim() ?? '';
    // A link straight to the drawing: that one file, as if it had been dropped.
    if (type.startsWith('image/') || type === 'application/pdf') {
      await res.body?.cancel();
      const direct = page.toString();
      return reply({ direct: true, title: null, areaM2: null, rooms: null, ceilingMm: null, images: [{ url: direct, sig: await sign(caller.userId, direct) }] });
    }
    if (!/html/.test(type)) {
      await res.body?.cancel();
      return reply({ error: 'refused', why: 'type' }, 200);
    }
    const bytes = await bodyWithin(res, MAX_PAGE_BYTES);
    if (!bytes) return reply({ error: 'refused', why: 'size' }, 200);
    const listing = parseListing(new TextDecoder().decode(bytes), page.toString());
    const images = await Promise.all(listing.images.slice(0, MAX_IMAGES).map(async (u) => ({ url: u, sig: await sign(caller.userId, u) })));
    return reply({ ...listing, images });
  } catch (error) {
    console.error('read-listing failed:', error);
    return reply({ error: error instanceof Error ? error.message : 'Unknown error' }, 500);
  }
});
