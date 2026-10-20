import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { callerHasProjectAccess, verifiedCaller } from "../_shared/auth.ts";
import { checkRateLimit, rateLimitedBody } from "../_shared/rateLimit.ts";

// Fetched any URL and wrote it with the service role into any project's folder
// (granskning 2026-10-20, SEC-03). Now: a signed-in member of that project,
// Pinterest's image hosts only (also after redirects), images only, bounded size,
// and a filename that cannot climb out of the folder.
const ALLOWED_HOST = /(^|\.)pinimg\.com$/i;
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_REDIRECTS = 3;

function allowedUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && ALLOWED_HOST.test(u.hostname) ? u : null;
  } catch {
    return null;
  }
}

async function fetchAllowed(url: URL, headers: Record<string, string>): Promise<Response | null> {
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(current, { headers, redirect: "manual" });
    if (res.status >= 300 && res.status < 400) {
      const next = allowedUrl(new URL(res.headers.get("location") ?? "", current).toString());
      if (!next) return null;
      current = next;
      continue;
    }
    return res;
  }
  return null;
}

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

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: getCorsHeaders(req) });
  }

  const json = { ...getCorsHeaders(req), 'Content-Type': 'application/json' };
  const caller = await verifiedCaller(req);
  if (!caller || caller.isAnonymous) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: json });
  }

  try {
    const { imageUrl, projectId, filename } = await req.json();

    if (typeof imageUrl !== "string" || !allowedUrl(imageUrl) || !projectId) {
      return new Response(
        JSON.stringify({ error: "imageUrl (a Pinterest image) and projectId are required" }),
        { status: 400, headers: json }
      );
    }
    if (!(await callerHasProjectAccess(caller, projectId))) {
      return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: json });
    }
    const verdict = await checkRateLimit(req, "proxy-image", { anon: 0, authenticated: 120 }, true);
    if (!verdict.allowed) {
      return new Response(JSON.stringify(rateLimitedBody()), { status: 429, headers: json });
    }

    // Try different image URL sizes (Pinterest blocks /originals/ but allows /736x/)
    const urlsToTry = [imageUrl];
    if (imageUrl.includes("/originals/")) {
      urlsToTry.push(imageUrl.replace("/originals/", "/736x/"));
      urlsToTry.push(imageUrl.replace("/originals/", "/474x/"));
    }

    let imgResponse: Response | null = null;
    for (const tryUrl of urlsToTry) {
      const allowed = allowedUrl(tryUrl);
      if (!allowed) continue;
      const res = await fetchAllowed(allowed, {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "image/webp,image/apng,image/*,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
          "Referer": "https://www.pinterest.com/",
          "Sec-Fetch-Dest": "image",
          "Sec-Fetch-Mode": "no-cors",
          "Sec-Fetch-Site": "cross-site",
      });
      if (res?.ok) {
        imgResponse = res;
        break;
      }
    }

    if (!imgResponse || !imgResponse.ok) {

      return new Response(
        JSON.stringify({ error: "Failed to download image from all URL variants" }),
        { status: 502, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    const contentType = imgResponse.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) {
      return new Response(JSON.stringify({ error: "Not an image" }), { status: 415, headers: json });
    }
    const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
    const arrayBuffer = await imgResponse.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_BYTES) {
      return new Response(JSON.stringify({ error: "Image too large" }), { status: 413, headers: json });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    const cleaned = typeof filename === "string" ? filename.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) : "";
    const safeName = cleaned || `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    const filePath = `projects/${projectId}/inspiration/${safeName}.${ext}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from("project-files")
      .upload(filePath, arrayBuffer, { contentType });

    if (uploadError) {
      return new Response(
        JSON.stringify({ error: `Upload failed: ${uploadError.message}` }),
        { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    // Hand back the storage path; the caller stores it and signs on read.
    return new Response(
      JSON.stringify({ storageUrl: filePath }),
      { headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message || "Proxy failed" }),
      { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  }
});
