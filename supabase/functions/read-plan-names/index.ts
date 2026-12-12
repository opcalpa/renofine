import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { checkRateLimit, rateLimitedBody } from '../_shared/rateLimit.ts';
import { MAX_THINGS, parseThings, thingsRequest } from '../_shared/planThings.ts';

/**
 * The room names on a drawing whose text is line work, not a text layer.
 *
 * An AutoCAD export draws "KORRIDOR" as strokes, so the vector import finds
 * the rooms but none of their names. The import dialog asks first ("the page
 * is sent away, ≈ 2 öre"); on a yes it renders the page and sends it here.
 * Only the names and where they sit come back; the client puts each name on
 * the room it falls in, exactly as it does with a text layer.
 *
 * Sonnet, not Haiku: on Furusundsgatan's A1 sheet (19 Oct) Haiku answered in
 * a downscaled pixel space and read an oven as a room; Sonnet placed all nine
 * labels on their words.
 */
const RATE_LIMIT_SCOPE = 'read-plan-names';
const RATE_LIMIT_TIERS = { anon: 5, authenticated: 30, windowMinutes: 60 };
const MAX_IMAGE_CHARS = 12_000_000;
const ANTHROPIC_MODEL = 'claude-sonnet-5-5';
const ANTHROPIC_VERSION = '2023-06-01';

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

interface PlanName {
  name: string;
  /** Centre of the written words, in the image's pixels. */
  x: number;
  y: number;
}

/**
 * A picture (a broker's plan, a screenshot, a photo of a sketch) has no scale on it, so a size
 * written with a room ("Sovrum 11 m²", "Bed room 10'x12'") is kept: the client takes the scale
 * from it. Measured 19 Oct on Killinge (3 broker plans) and seven sketches: 23/23 names, labels
 * within 2–9 px of hand-placed ones.
 *
 * The codes written in the furnishings (G, K/F, TM) come back apart from the rooms, in the same
 * call: they name the box they stand in (Treor's fridge-freezer, 26 okt). The client never grows a
 * room from one (picturePlan.ts `isFixtureCode`).
 */
function buildPicturePrompt(width: number, height: number) {
  return `This is a floor plan, ${width} × ${height} pixels: a sale plan, an architect's drawing, a screenshot or a photo of a hand sketch. List every ROOM or outdoor area that has a written label (bedroom, kitchen, bath, WC, hall, balcony, storage …). Skip furniture, appliance and legend labels, wardrobe and appliance codes (G, L, S, K/F, TM/TT, VVB, shelves), the title block and the company name. Keep a size written with the room ("Sovrum 1 ca 11 m²", "Bed room 10'x12'") in the label. For each, give the label text and the pixel box around the written words: left, top, right, bottom, with (0,0) the top-left corner and (${width},${height}) the bottom-right. Separately, under "codes", list every wardrobe or appliance code written inside a furnishing (G, L, S, K/F, KF, TM, TT, DM, VVB) the same way, one entry per place it is written. Answer with JSON only, nothing else: {"rooms":[{"name":"…","box":[120,340,260,380]}],"codes":[{"name":"K/F","box":[850,620,900,670]}]}`;
}

/** A pixel box per label, not a centre: centres in percent landed at 70 % of a label's height (19 Oct). */
function buildPrompt(width: number, height: number) {
  return `This is a floor plan, ${width} × ${height} pixels: a sale plan or an architect's drawing. List every ROOM or outdoor area that has a written label (bedroom, kitchen, bath, WC, hall, corridor, balcony, storage …). Skip furniture, appliance and legend labels, dimensions, the title block and the company name. Give the room's name only, without any area written with it. For each, give the label text and the pixel box around the written words: left, top, right, bottom, with (0,0) the top-left corner and (${width},${height}) the bottom-right. Answer with JSON only, nothing else: {"rooms":[{"name":"…","box":[120,340,260,380]}]}`;
}

/**
 * kind 'openings': a broker's picture's doors and windows as pixel boxes, the client snaps each to its
 * walls (held-out 19 Oct, 12 pictures in three styles: windows near the facit on 10 of 12 against 3 for
 * the pixel rules, doors 6 of 12 against 2). Asked beside the names, never in their prompt: the names
 * are measured 23/23 and stay as they are.
 */
function buildOpeningsPrompt(width: number, height: number) {
  return `This is a floor plan, ${width} × ${height} pixels. List every DOOR and every WINDOW drawn on it. A door is a door leaf (usually drawn with its swing arc) or a sliding or folding door; on a plan that draws no door leaves at all, every doorway in a wall between two rooms or to the outside is a door. A window is glazing drawn in a wall (thin parallel lines or a lighter break in a thick wall). Skip furniture, wardrobes, stairs and the outline of balconies and terraces. For each, give the pixel box around it: left, top, right, bottom, with (0,0) the top-left corner and (${width},${height}) the bottom-right. Answer with JSON only, nothing else: {"doors":[[120,340,160,380]],"windows":[[400,10,460,22]]}`;
}

type Box = [number, number, number, number];

function narrowBoxes(list: unknown, width: number, height: number): Box[] {
  if (!Array.isArray(list)) return [];
  const out: Box[] = [];
  for (const b of list) {
    const box = Array.isArray(b) ? b.map(Number) : [];
    if (box.length !== 4 || box.some((n) => !Number.isFinite(n))) continue;
    const [l, t, r, bt] = box;
    if (r <= l || bt <= t || r < 0 || bt < 0 || l > width || t > height) continue;
    out.push([l, t, r, bt]);
  }
  return out.slice(0, 200);
}

async function readOpenings(image: string, width: number, height: number): Promise<{ doors: Box[]; windows: Box[] }> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not configured');
  const t0 = Date.now();
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': ANTHROPIC_VERSION, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: ANTHROPIC_MODEL,
      max_tokens: 3000,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: image } },
            { type: 'text', text: buildOpeningsPrompt(width, height) },
          ],
        },
      ],
    }),
  });
  if (!response.ok) {
    console.error('Anthropic API error:', await response.text());
    throw new Error(`Anthropic API error: ${response.status}`);
  }
  const data = await response.json();
  const text: string = (data.content ?? []).map((c: { text?: string }) => c.text ?? '').join('');
  const openings = (() => {
    try {
      const raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
      return { doors: narrowBoxes(raw?.doors, width, height), windows: narrowBoxes(raw?.windows, width, height) };
    } catch {
      return { doors: [], windows: [] };
    }
  })();
  traceLLM({
    model: ANTHROPIC_MODEL,
    label: 'lab:renofine:plan-openings',
    tokens: { in: data.usage?.input_tokens || 0, out: data.usage?.output_tokens || 0 },
    latencyMs: Date.now() - t0,
    meta: { width, height, doors: openings.doors.length, windows: openings.windows.length },
  });
  return openings;
}

/** A cut-out is a 260 px PNG: tens of kB in base64. */
const MAX_CROP_CHARS = 400_000;

/**
 * kind 'things': what each drawn thing on a broker's picture IS, one word per cut-out (beslut 12 dec importens steg
 * (A)). The client cuts the boxes its geometry found; the words replace the sorting by size in mm, which wobbled
 * with the scale. Measured on 32 cut-outs: Sonnet 32 of 32, twice.
 */
async function readThings(crops: string[]): Promise<(string | null)[]> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not configured');
  const t0 = Date.now();
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': ANTHROPIC_VERSION, 'content-type': 'application/json' },
    body: JSON.stringify(thingsRequest(ANTHROPIC_MODEL, crops)),
  });
  if (!response.ok) {
    console.error('Anthropic API error:', await response.text());
    throw new Error(`Anthropic API error: ${response.status}`);
  }
  const data = await response.json();
  const text: string = (data.content ?? []).map((c: { text?: string }) => c.text ?? '').join('');
  const things = parseThings(text, crops.length);
  traceLLM({
    model: ANTHROPIC_MODEL,
    label: 'lab:renofine:plan-things',
    tokens: { in: data.usage?.input_tokens || 0, out: data.usage?.output_tokens || 0 },
    latencyMs: Date.now() - t0,
    meta: { crops: crops.length, answered: things.filter(Boolean).length },
  });
  return things;
}

function narrow(rooms: unknown, width: number, height: number): PlanName[] {
  if (!Array.isArray(rooms)) return [];
  const names: PlanName[] = [];
  for (const r of rooms) {
    const name = typeof r?.name === 'string' ? r.name.trim().slice(0, 60) : '';
    const box = Array.isArray(r?.box) ? r.box.map(Number) : [];
    if (!name || box.length !== 4 || box.some((n: number) => !Number.isFinite(n))) continue;
    const x = (box[0] + box[2]) / 2;
    const y = (box[1] + box[3]) / 2;
    if (x < 0 || y < 0 || x > width || y > height) continue;
    names.push({ name, x, y });
  }
  return names;
}

async function readNames(image: string, width: number, height: number, picture: boolean): Promise<PlanName[]> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not configured');
  const t0 = Date.now();
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': ANTHROPIC_VERSION, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: ANTHROPIC_MODEL,
      max_tokens: 2000,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: image } },
            { type: 'text', text: picture ? buildPicturePrompt(width, height) : buildPrompt(width, height) },
          ],
        },
      ],
    }),
  });
  if (!response.ok) {
    console.error('Anthropic API error:', await response.text());
    throw new Error(`Anthropic API error: ${response.status}`);
  }
  const data = await response.json();
  const text: string = (data.content ?? []).map((c: { text?: string }) => c.text ?? '').join('');
  const names = (() => {
    try {
      const raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
      // A picture's codes ride along with its names; the client tells them apart by what they say.
      return [...narrow(raw?.rooms, width, height), ...(picture ? narrow(raw?.codes, width, height) : [])];
    } catch {
      return [];
    }
  })();
  traceLLM({
    model: ANTHROPIC_MODEL,
    label: 'lab:renofine:plan-names',
    tokens: { in: data.usage?.input_tokens || 0, out: data.usage?.output_tokens || 0 },
    latencyMs: Date.now() - t0,
    meta: { width, height, names: names.length, kind: picture ? 'picture' : 'drawing' },
  });
  return names;
}

serve(async (req) => {
  const headers = { ...getCorsHeaders(req), 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

  try {
    const { image, width, height, kind, crops } = await req.json();
    // verify_jwt = true (the default), so the JWT's sub is trusted; a guest is an anonymous user.
    // The openings and the things have their own count, so the guest's cap is per picture, not per call.
    const scope = kind === 'openings' || kind === 'things' ? `${RATE_LIMIT_SCOPE}:${kind}` : RATE_LIMIT_SCOPE;
    const rl = await checkRateLimit(req, scope, RATE_LIMIT_TIERS, true);
    if (!rl.allowed) return new Response(JSON.stringify(rateLimitedBody({ names: [] })), { headers, status: 429 });

    if (kind === 'things') {
      if (!Array.isArray(crops) || !crops.length || crops.length > MAX_THINGS || crops.some((c) => typeof c !== 'string' || !c || c.length > MAX_CROP_CHARS)) {
        return new Response(JSON.stringify({ error: `crops must be 1–${MAX_THINGS} PNG cut-outs`, things: [] }), { headers, status: 400 });
      }
      const things = await readThings(crops);
      return new Response(JSON.stringify({ things, names: [], model: ANTHROPIC_MODEL }), { headers, status: 200 });
    }

    if (typeof image !== 'string' || !image || image.length > MAX_IMAGE_CHARS) {
      return new Response(JSON.stringify({ error: 'image is missing or too large', names: [] }), { headers, status: 400 });
    }
    if (!(width > 0) || !(height > 0)) {
      return new Response(JSON.stringify({ error: 'width and height are required', names: [] }), { headers, status: 400 });
    }

    if (kind === 'openings') {
      const openings = await readOpenings(image, width, height);
      return new Response(JSON.stringify({ openings, names: [], model: ANTHROPIC_MODEL }), { headers, status: 200 });
    }
    const names = await readNames(image, width, height, kind === 'picture');
    return new Response(JSON.stringify({ names, model: ANTHROPIC_MODEL }), { headers, status: 200 });
  } catch (error) {
    console.error('read-plan-names failed:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error', names: [] }),
      { headers, status: 500 },
    );
  }
});
