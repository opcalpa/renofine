import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { checkRateLimit, rateLimitedBody } from '../_shared/rateLimit.ts';
import { verifiedCaller } from '../_shared/auth.ts';
import { ANTHROPIC_VERSION, type PlanRoomForPhotos } from '../_shared/roomPhotos.ts';
import { PHOTO_PICK_MODEL, PICK_BATCH, photoPickRequest, picksInOrder, type PhotoPick, type PickPhoto } from '../_shared/photoPick.ts';

/**
 * A folder of a home's photos, sorted by room from small copies before any is read in full (BACKLOG
 * folder-picks-the-best-photos-2026-12-16): thirty at a time, 512 px on the long side. What comes back is which
 * room each is of and how much of it shows; the app chooses, and the owner sees the choice before it is read.
 *
 * Gated by `npm run deploy:fn -- pick-room-photos`; measured by evals/run-photo-pick.mjs (two homes).
 * Nothing is stored: the copies travel to Anthropic for this one answer.
 */
const RATE_LIMIT_SCOPE = 'pick-room-photos';
// Three hundred photos are ten calls: three such folders an hour.
const RATE_LIMIT_TIERS = { anon: 0, authenticated: 30, windowMinutes: 60 };
// 512 px JPEG at quality 0.7 is 30–60 kB; four times that is not a small copy.
const MAX_IMAGE_CHARS = 320_000;
const MAX_ROOMS = 60;

const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5002',
  'http://localhost:3000',
  'https://app.renofine.com',
  'https://renofine.com',
];

function getCorsHeaders(req: Request) {
  const origin = req.headers.get('origin') || '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}

// --- aidev-admin: thin push adapter (observability, fail-silent) ---
function traceLLM(record: Record<string, unknown>) {
  const key = Deno.env.get('AIDEV_INGEST_KEY');
  if (!key) return;
  const endpoint = Deno.env.get('AIDEV_ENDPOINT') || 'http://localhost:5007';
  try {
    fetch(`${endpoint}/api/ingest`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-ingest-key': key },
      body: JSON.stringify({ project: 'renofine', ...record }),
    }).catch(() => {});
  } catch {
    /* observability must never sink the request */
  }
}

/** The plan as the client sends it, kept to names, areas and short lists: it goes into the prompt. */
function narrowRooms(raw: unknown): PlanRoomForPhotos[] {
  if (!Array.isArray(raw)) return [];
  const text = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  return raw.slice(0, MAX_ROOMS).flatMap((r) => {
    const name = text(r?.name, 60);
    if (!name) return [];
    const areaM2 = Number(r?.areaM2);
    const drawn = Array.isArray(r?.drawn) ? r.drawn.map((d: unknown) => text(d, 40)).filter(Boolean).slice(0, 30) : [];
    const floor = text(r?.floor, 30);
    return [{ name, areaM2: Number.isFinite(areaM2) ? Math.round(areaM2 * 100) / 100 : 0, drawn, ...(floor ? { floor } : {}) }];
  });
}

async function pick(photos: PickPhoto[], rooms: PlanRoomForPhotos[]): Promise<PhotoPick[]> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not configured');
  const t0 = Date.now();
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': ANTHROPIC_VERSION, 'content-type': 'application/json' },
    body: JSON.stringify(photoPickRequest(PHOTO_PICK_MODEL, rooms, photos)),
  });
  if (!response.ok) {
    console.error('Anthropic API error:', await response.text());
    throw new Error(`Anthropic API error: ${response.status}`);
  }
  const data = await response.json();
  if (data.stop_reason !== 'end_turn') throw new Error(`stop ${data.stop_reason}`);
  const text: string = (data.content ?? []).find((c: { type: string }) => c.type === 'text')?.text ?? '';
  const picks = picksInOrder(JSON.parse(text), photos.length, rooms.map((r) => r.name));
  traceLLM({
    model: PHOTO_PICK_MODEL,
    label: 'lab:renofine:photo-pick',
    tokens: { in: data.usage?.input_tokens || 0, out: data.usage?.output_tokens || 0 },
    latencyMs: Date.now() - t0,
    meta: { photos: photos.length, rooms: rooms.length, unknown: picks.filter((p) => p.room === 'okänt').length },
  });
  return picks;
}

serve(async (req) => {
  const headers = { ...getCorsHeaders(req), 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

  try {
    // A model call: only a signed-in caller (a guest is an anonymous user) may spend one.
    const caller = await verifiedCaller(req);
    if (!caller) return new Response(JSON.stringify({ error: 'sign in first' }), { headers, status: 401 });
    const rl = await checkRateLimit(req, RATE_LIMIT_SCOPE, RATE_LIMIT_TIERS, true);
    if (!rl.allowed) return new Response(JSON.stringify(rateLimitedBody({})), { headers, status: 429 });

    const { photos, rooms } = await req.json();
    const ok =
      Array.isArray(photos) && photos.length > 0 && photos.length <= PICK_BATCH &&
      photos.every((p) => typeof p?.image === 'string' && p.image.length > 0 && p.image.length <= MAX_IMAGE_CHARS);
    if (!ok) return new Response(JSON.stringify({ error: 'photos are missing, too many or too large' }), { headers, status: 400 });
    const small: PickPhoto[] = photos.map((p: { image: string; folder?: unknown }) => ({
      image: p.image,
      // The owner's own word for the folder goes into the prompt: short, and one line.
      ...(typeof p.folder === 'string' && p.folder.trim() ? { folder: p.folder.replace(/["\n\r]/g, ' ').trim().slice(0, 40) } : {}),
    }));
    return new Response(JSON.stringify({ picks: await pick(small, narrowRooms(rooms)), model: PHOTO_PICK_MODEL }), { headers, status: 200 });
  } catch (error) {
    console.error('pick-room-photos failed:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), { headers, status: 500 });
  }
});
