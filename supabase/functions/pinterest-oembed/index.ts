import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { callerHasProjectAccess, verifiedCaller } from "../_shared/auth.ts";

// Checked only that an Authorization header existed, then wrote with the
// service role into whatever projectId it was given (card
// two-edge-functions-write-anywhere-with-service-key). Now: a verified caller,
// a real Pinterest address, and a storage write only into a project the caller
// owns or is shared on, from Pinterest's image hosts, images only, bounded size.
const PIN_HOST = /(^|\.)(pinterest\.[a-z]{2,3}(\.[a-z]{2})?|pin\.it)$/i;
const IMAGE_HOST = /(^|\.)pinimg\.com$/i;
const MAX_BYTES = 10 * 1024 * 1024;

function isPinterestUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && PIN_HOST.test(u.hostname);
  } catch {
    return false;
  }
}

/**
 * A pin.it short link (the phone app's Share) leads to the pin through Pinterest's own redirects. Follow them by hand,
 * every hop on a Pinterest host, and answer with the pin's own address; anything else is not a pin.
 */
async function pinAddress(raw: string): Promise<string | null> {
  let url = raw;
  for (let hop = 0; hop < 4; hop++) {
    const u = new URL(url);
    // The whole segment: a pin's slug can carry encoded letters (k%C3%B6k--123), and a part of it is another pin.
    const id = u.pathname.match(/^\/pin\/([^/?#]+)/)?.[1];
    if (id && /(^|\.)pinterest\./i.test(u.hostname)) return `https://www.pinterest.com/pin/${id}/`;
    if (!/(^|\.)pin\.it$/i.test(u.hostname) && hop === 0) return null;
    const res = await fetch(url, { redirect: "manual", headers: { "User-Agent": "Mozilla/5.0 (compatible; Renofine/1.0)" } });
    const next = res.headers.get("location");
    await res.body?.cancel();
    if (!next) return null;
    url = new URL(next, url).toString();
    if (!isPinterestUrl(url)) return null;
  }
  return null;
}

function isPinterestImage(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && IMAGE_HOST.test(u.hostname);
  } catch {
    return false;
  }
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
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: getCorsHeaders(req) });
  }

  const caller = await verifiedCaller(req);
  if (!caller) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }

  try {
    const { pinUrl: givenUrl, projectId } = await req.json();

    if (!givenUrl) {
      return new Response(
        JSON.stringify({ error: "pinUrl is required" }),
        { status: 400, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    const pinUrl = isPinterestUrl(givenUrl) ? await pinAddress(givenUrl) : null;
    if (!pinUrl) {
      return new Response(
        JSON.stringify({ error: "Invalid Pinterest URL" }),
        { status: 400, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    if (projectId && !(await callerHasProjectAccess(caller, projectId))) {
      return new Response(
        JSON.stringify({ error: "Forbidden" }),
        { status: 403, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    // Fetch from Pinterest oEmbed
    const oEmbedUrl = `https://www.pinterest.com/oembed.json?url=${encodeURIComponent(pinUrl)}`;

    const response = await fetch(oEmbedUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; Renofine/1.0)",
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        return new Response(
          JSON.stringify({ error: "Pin not found" }),
          { status: 404, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Pinterest API error: ${response.status}`);
    }

    const data = await response.json();

    // Get largest possible image URL
    // Pinterest sizes: 236x, 474x, 736x, originals
    let imageUrl = data.thumbnail_url || "";
    if (imageUrl.includes("/236x/")) {
      imageUrl = imageUrl.replace("/236x/", "/originals/");
    } else if (imageUrl.includes("/474x/")) {
      imageUrl = imageUrl.replace("/474x/", "/originals/");
    } else if (imageUrl.includes("/736x/")) {
      imageUrl = imageUrl.replace("/736x/", "/originals/");
    }

    // Extract pin ID from URL
    const pinIdMatch = pinUrl.match(/\/pin\/(\d+)/);
    const pinId = String(pinIdMatch ? pinIdMatch[1] : data.pin_id || "").replace(/[^0-9a-zA-Z_-]/g, "").slice(0, 40);

    // Download image server-side and upload to Supabase Storage to avoid CORS
    let storageUrl: string | null = null;
    if (imageUrl && projectId && !caller.isAnonymous && isPinterestImage(imageUrl)) {
      try {
        const imgResponse = await fetch(imageUrl, {
          headers: { "User-Agent": "Mozilla/5.0 (compatible; Renofine/1.0)" },
        });
        const contentType = imgResponse.headers.get("content-type") || "";
        const arrayBuffer = imgResponse.ok && isPinterestImage(imgResponse.url) && contentType.startsWith("image/")
          ? await imgResponse.arrayBuffer()
          : null;
        if (arrayBuffer && arrayBuffer.byteLength <= MAX_BYTES) {
          const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";

          const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
          const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
          const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

          const filePath = `projects/${projectId}/Uppladdade filer/${Date.now()}-pin-${pinId}.${ext}`;
          const { error: uploadError } = await supabaseAdmin.storage
            .from("project-files")
            .upload(filePath, arrayBuffer, { contentType });

          if (!uploadError) {
            // Hand back the storage path; the caller stores it and signs on read.
            storageUrl = filePath;
          } else {
            console.error("Storage upload error:", uploadError);
          }
        }
      } catch (imgErr) {
        console.error("Failed to proxy image to storage:", imgErr);
      }
    }

    const result = {
      pinId,
      title: data.title || "Pinterest pin",
      imageUrl,
      storageUrl,
      authorName: data.author_name || "",
      authorUrl: data.author_url || "",
      sourceUrl: pinUrl,
      width: data.width || data.thumbnail_width || 0,
      height: data.height || data.thumbnail_height || 0,
    };

    return new Response(
      JSON.stringify(result),
      { headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Failed to fetch pin data" }),
      { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  }
});
