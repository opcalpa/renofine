import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { checkRateLimit, rateLimitedBody } from '../_shared/rateLimit.ts';
import { verifiedCaller } from '../_shared/auth.ts';
import {
  ANTHROPIC_VERSION,
  ROOM_PHOTO_MODEL,
  roomPhotoRequest,
  type PlanRoomForPhotos,
  type RoomPhotoAnswer,
} from '../_shared/roomPhotos.ts';

/**
 * Foton fyller rummet: one phone photo, read against the plan already drawn. The phone sends the
 * photo (a JPEG, downscaled to 1568 px on its long side) and what the plan holds per room; what comes
 * back is a proposal the owner confirms row by row (Ta med / Hoppa över / Ändra). Nothing is written
 * here: the client applies only what the owner keeps, with the same commands as drawing by hand.
 *
 * Gated by `npm run deploy:fn -- read-room-photos` (evals/run-room-photos.mjs, 28 photos of home A).
 * The photo is not stored: it travels to Anthropic for this one answer and nowhere else.
 */
const RATE_LIMIT_SCOPE = 'read-room-photos';
// A home of nine rooms at three photos each is ~30 calls; twice that per hour leaves room for retakes.
const RATE_LIMIT_TIERS = { anon: 0, authenticated: 80, windowMinutes: 60 };
const MAX_IMAGE_CHARS = 6_000_000;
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

async function readPhoto(image: string, rooms: PlanRoomForPhotos[]): Promise<RoomPhotoAnswer> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not configured');
  const t0 = Date.now();
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': ANTHROPIC_VERSION, 'content-type': 'application/json' },
    body: JSON.stringify(roomPhotoRequest(ROOM_PHOTO_MODEL, rooms, image)),
  });
  if (!response.ok) {
    console.error('Anthropic API error:', await response.text());
    throw new Error(`Anthropic API error: ${response.status}`);
  }
  const data = await response.json();
  if (data.stop_reason !== 'end_turn') throw new Error(`stop ${data.stop_reason}`);
  const text: string = (data.content ?? []).find((c: { type: string }) => c.type === 'text')?.text ?? '';
  const answer = JSON.parse(text) as RoomPhotoAnswer;
  traceLLM({
    model: ROOM_PHOTO_MODEL,
    label: 'lab:renofine:room-photo',
    tokens: { in: data.usage?.input_tokens || 0, out: data.usage?.output_tokens || 0 },
    latencyMs: Date.now() - t0,
    meta: { rooms: rooms.length, planRoom: answer.room?.planRoom, items: answer.items?.length ?? 0 },
  });
  return answer;
}

serve(async (req) => {
  const headers = { ...getCorsHeaders(req), 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

  try {
    // A model call per photo: only a signed-in caller (a guest is an anonymous user) may spend one.
    const caller = await verifiedCaller(req);
    if (!caller) return new Response(JSON.stringify({ error: 'sign in first' }), { headers, status: 401 });
    const rl = await checkRateLimit(req, RATE_LIMIT_SCOPE, RATE_LIMIT_TIERS, true);
    if (!rl.allowed) return new Response(JSON.stringify(rateLimitedBody({})), { headers, status: 429 });

    const { image, rooms } = await req.json();
    if (typeof image !== 'string' || !image || image.length > MAX_IMAGE_CHARS) {
      return new Response(JSON.stringify({ error: 'image is missing or too large' }), { headers, status: 400 });
    }
    const answer = await readPhoto(image, narrowRooms(rooms));
    return new Response(JSON.stringify({ answer, model: ROOM_PHOTO_MODEL }), { headers, status: 200 });
  } catch (error) {
    console.error('read-room-photos failed:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { headers, status: 500 },
    );
  }
});
