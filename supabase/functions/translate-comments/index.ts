import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { verifiedCaller, validWorkerToken } from "../_shared/auth.ts";
import { checkRateLimit, rateLimitedBody } from "../_shared/rateLimit.ts";
import { glossaryPrompt, keepSignatures } from "../_shared/tradeGlossary.ts";
import { textSourceHash } from "../_shared/translationSource.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

// Spends our model key, so: a signed-in user or a live worker link, a cap per
// hour, and a bounded body (granskning 2026-10-20, SEC-02: it answered 200 to anyone).
const MAX_ITEMS = 200;
const MAX_CHARS = 20000;
const LANGUAGES = ["en", "sv", "de", "fr", "es", "pl", "uk", "ro", "lt", "et"];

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

  try {
    const { comments, targetLanguage, workerToken } = await req.json();
    const json = { ...getCorsHeaders(req), "Content-Type": "application/json" };

    const caller = await verifiedCaller(req);
    const worker = caller && !caller.isAnonymous ? null : await validWorkerToken(workerToken);
    if ((!caller || caller.isAnonymous) && !worker) {
      return new Response(JSON.stringify({ error: "Not signed in" }), { status: 401, headers: json });
    }
    // Keyed on IP: the worker link has no user, and the verified user is checked above.
    const verdict = await checkRateLimit(req, "translate-comments", { anon: 60, authenticated: 120 }, false);
    if (!verdict.allowed) {
      return new Response(JSON.stringify(rateLimitedBody()), { status: 429, headers: json });
    }

    if (!comments || !Array.isArray(comments) || comments.length === 0) {
      return new Response(
        JSON.stringify({ error: "comments array is required" }),
        { status: 400, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    const chars = comments.reduce((n: number, c: { content?: unknown }) => n + (typeof c?.content === "string" ? c.content.length : 0), 0);
    if (comments.length > MAX_ITEMS || chars > MAX_CHARS) {
      return new Response(JSON.stringify({ error: "Too much text in one call" }), { status: 413, headers: json });
    }

    if (!targetLanguage || !LANGUAGES.includes(targetLanguage)) {
      return new Response(
        JSON.stringify({ error: "targetLanguage is required" }),
        { status: 400, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    const openaiApiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiApiKey) {
      return new Response(
        JSON.stringify({ error: "OpenAI API key not configured" }),
        { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    const languageNames: Record<string, string> = {
      en: "English", sv: "Swedish", de: "German", fr: "French",
      es: "Spanish", pl: "Polish", uk: "Ukrainian", ro: "Romanian",
      lt: "Lithuanian", et: "Estonian",
    };

    const targetName = languageNames[targetLanguage];

    // The same words in the same language are translated once and read back after that, so a text
    // reads the same every time the page opens (nattprov 3 nov).
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const items = comments as { id: string; content: string }[];
    const hashes = await Promise.all(items.map((c) => textSourceHash(String(c.content ?? ""))));
    const { data: cachedRows } = await sb
      .from("text_translations")
      .select("source_hash, translated")
      .eq("language", targetLanguage)
      .in("source_hash", [...new Set(hashes)]);
    const cached = new Map((cachedRows ?? []).map((r) => [r.source_hash as string, r.translated as string]));
    const missing = items.map((c, i) => ({ c, i })).filter(({ i }) => !cached.has(hashes[i]));

    if (missing.length === 0) {
      const translations = items.map((c, i) => ({ id: c.id, translatedContent: cached.get(hashes[i])! }));
      return new Response(JSON.stringify({ translations }), { headers: json });
    }

    const numberedComments = missing
      .map(({ c }, k: number) => `[${k}] ${c.content}`)
      .join("\n---\n");

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${openaiApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.1,
        messages: [
          {
            role: "system",
            content: `You are a translator. Translate each numbered comment to ${targetName}. Preserve all @[Name](id) mention markers exactly as-is — do NOT translate text inside them.
${glossaryPrompt(targetLanguage)}
Return ONLY a JSON array of objects with "index" (number) and "translatedContent" (string). No markdown, no explanation.`,
          },
          {
            role: "user",
            content: numberedComments,
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("OpenAI API error:", errorText);
      return new Response(
        JSON.stringify({ error: "Translation API error" }),
        { status: 502, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    const data = await response.json();
    const rawContent = data.choices?.[0]?.message?.content?.trim() || "[]";

    let parsed: { index: number; translatedContent: string }[];
    try {
      parsed = JSON.parse(rawContent);
    } catch {
      console.error("Failed to parse OpenAI response:", rawContent);
      return new Response(
        JSON.stringify({ error: "Invalid translation response" }),
        { status: 502, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    const fresh = new Map<number, string>();
    for (const item of parsed) {
      const hit = missing[item.index];
      if (hit && typeof item.translatedContent === "string") {
        fresh.set(hit.i, keepSignatures(String(hit.c.content ?? ""), item.translatedContent));
      }
    }
    const toCache = [...fresh].map(([i, translated]) => ({ source_hash: hashes[i], language: targetLanguage, translated }));
    if (toCache.length) {
      const { error: cacheError } = await sb
        .from("text_translations")
        .upsert(toCache, { onConflict: "source_hash,language", ignoreDuplicates: true });
      if (cacheError) console.error("text_translations write failed:", cacheError.message);
    }

    const translations = items
      .map((c, i) => ({ id: c.id, translatedContent: fresh.get(i) ?? cached.get(hashes[i]) }))
      .filter((t): t is { id: string; translatedContent: string } => !!t.id && typeof t.translatedContent === "string");

    return new Response(
      JSON.stringify({ translations }),
      { headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Translation failed" }),
      { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  }
});
