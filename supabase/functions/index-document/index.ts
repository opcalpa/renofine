/**
 * index-document: reads one project file into the "Fråga dina projektdokument" index.
 * Architecture: docs/rag-projektdokument-2026-11.md § 3.
 *
 * Called by the sweep in Filer (new or changed file by storage etag), never by a
 * trigger: the sweep heals moves, swaps, deletes and files that predate the index.
 *
 *   POST { projectId, filePath }   → index (or skip if this etag is already done)
 *   POST { projectId, remove: [] } → drop index rows for files no longer in storage
 *
 * Runs as the caller for the gate (signed in, owner or shared on the project) and
 * as service role for the work (download the file, write the index). Users have no
 * write policy on the index tables, so this function is the only way in.
 *
 * Text: a PDF's own text layer per page (unpdf) — that is what lets an answer cite
 * "sida 14". A page under 50 characters counts as scanned; a PDF that is all
 * scanned is "unsupported: scanned_pdf" in v1 (§ 3, Carl's question 2). An image is
 * read by gpt-4o-mini vision as one page. Embeddings: text-embedding-3-small.
 */
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { extractText, getDocumentProxy } from 'npm:unpdf@0.12.1';
import { verifiedCaller, callerHasProjectAccess } from '../_shared/auth.ts';
import { checkRateLimit, rateLimitedBody } from '../_shared/rateLimit.ts';
import { chunkPages, type PageText } from '../_shared/chunkPages.ts';

const RATE_LIMIT_SCOPE = 'index-document';
// A first sweep of a full project sends one call per file.
const RATE_LIMIT_TIERS = { anon: 0, authenticated: 600 };

const BUCKET = 'project-files';
const EMBEDDING_MODEL = 'text-embedding-3-small';
const EMBED_BATCH = 64;
const MAX_BYTES = 40 * 1024 * 1024;
const MAX_PAGES = 300;
const SCANNED_PAGE_CHARS = 50;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5002',
  'http://localhost:3000',
  'https://app.renofine.com',
  'https://renofine.com',
];

function cors(req: Request) {
  const origin = req.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(req), 'Content-Type': 'application/json' },
  });
}

const admin = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

type Admin = ReturnType<typeof admin>;

interface StorageInfo {
  etag: string;
  mimeType: string;
  size: number;
}

function splitPath(filePath: string) {
  const slash = filePath.lastIndexOf('/');
  return { dir: filePath.slice(0, slash), name: filePath.slice(slash + 1) };
}

/** The file's current etag, type and size, or null when it is no longer in storage. */
async function storageInfo(sb: Admin, filePath: string): Promise<StorageInfo | null> {
  const { dir, name } = splitPath(filePath);
  const { data, error } = await sb.storage.from(BUCKET).list(dir, { search: name, limit: 100 });
  if (error) throw new Error(`storage list failed: ${error.message}`);
  const item = (data ?? []).find((f) => f.name === name);
  if (!item?.metadata) return null;
  const meta = item.metadata as Record<string, unknown>;
  return {
    etag: String(meta.eTag ?? item.updated_at ?? ''),
    mimeType: String(meta.mimetype ?? ''),
    size: Number(meta.size ?? 0),
  };
}

/** "projects/{pid}/Kök/el/fläkt.pdf" → "Kök/el" ("/" at the root). */
function folderOf(filePath: string, projectId: string): string {
  const rest = filePath.slice(`projects/${projectId}/`.length);
  const slash = rest.lastIndexOf('/');
  return slash < 0 ? '/' : rest.slice(0, slash);
}

async function pdfPages(bytes: Uint8Array): Promise<PageText[]> {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: false });
  return (text as string[]).map((t, i) => ({ page: i + 1, text: t ?? '' }));
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

async function imageText(bytes: Uint8Array, mimeType: string, apiKey: string): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0,
      max_tokens: 4096,
      messages: [
        {
          role: 'system',
          content:
            'Skriv av ALL text i bilden exakt som den står, rad för rad, med siffror, koder och belopp oförändrade. ' +
            'Svara bara med texten. Finns ingen läsbar text: svara med en tom sträng.',
        },
        {
          role: 'user',
          content: [{ type: 'image_url', image_url: { url: `data:${mimeType};base64,${toBase64(bytes)}` } }],
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI vision ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? '';
}

/**
 * One sentence that says what the document IS, so a page of numbers can still be found by
 * what a person would ask (docs/rag-projektdokument-2026-11.md, dag 4). Reads the first
 * ~3 000 characters. Never personal identity numbers.
 */
async function describeDocument(pages: PageText[], fileName: string, folder: string, apiKey: string): Promise<string> {
  const text = pages.map((p) => p.text).join('\n').slice(0, 3000);
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0,
      max_tokens: 120,
      messages: [
        {
          role: 'system',
          content:
            'Beskriv dokumentet i EN mening på svenska, högst 40 ord: vilken sorts dokument (faktura, offert, kvitto, avtal, beslut, intyg, manual …), ' +
            'från vem, vad det gäller (vilket arbete eller vilka varor, vilket rum eller vilken del), och de vardagsord en hemägare skulle söka med ' +
            '(till exempel elektriker, rörmokare, markis, köpeskilling). INGA belopp, datum, siffror, personnummer, kontonummer eller telefonnummer: raden säger vad dokumentet är, aldrig vad det står i det. Bara meningen.',
        },
        { role: 'user', content: `Filnamn: ${fileName}\nMapp: ${folder}\n\n${text}` },
      ],
    }),
  });
  if (!res.ok) return '';
  const data = await res.json();
  return String(data.choices?.[0]?.message?.content ?? '').replace(/\s+/g, ' ').trim().slice(0, 400);
}

async function embed(texts: string[], apiKey: string): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH) {
    const res = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: EMBEDDING_MODEL, input: texts.slice(i, i + EMBED_BATCH) }),
    });
    if (!res.ok) throw new Error(`OpenAI embeddings ${res.status}: ${await res.text()}`);
    const data = await res.json();
    for (const d of data.data) out.push(d.embedding);
  }
  return out;
}

async function setStatus(sb: Admin, id: string, fields: Record<string, unknown>) {
  const { error } = await sb
    .from('indexed_documents')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(`status update failed: ${error.message}`);
}

async function indexFile(sb: Admin, projectId: string, filePath: string, force: boolean) {
  const info = await storageInfo(sb, filePath);
  if (!info) return { status: 'missing' as const };

  const { name } = splitPath(filePath);
  const { data: existing } = await sb
    .from('indexed_documents')
    .select('id, etag, status, chunk_count, reason')
    .eq('file_path', filePath)
    .maybeSingle();

  if (!force && existing && existing.etag === info.etag && (existing.status === 'indexed' || existing.status === 'unsupported')) {
    return { status: existing.status, chunks: existing.chunk_count, reason: existing.reason, skipped: true };
  }

  const { data: row, error: upsertError } = await sb
    .from('indexed_documents')
    .upsert(
      {
        project_id: projectId,
        file_path: filePath,
        file_name: name,
        etag: info.etag,
        mime_type: info.mimeType,
        status: 'pending',
        reason: null,
        error: null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'file_path' },
    )
    .select('id')
    .single();
  if (upsertError || !row) throw new Error(`upsert failed: ${upsertError?.message}`);

  const unsupported = async (reason: string, extra: Record<string, unknown> = {}) => {
    await sb.from('document_chunks').delete().eq('document_id', row.id);
    await setStatus(sb, row.id, { status: 'unsupported', reason, chunk_count: 0, indexed_at: new Date().toISOString(), ...extra });
    return { status: 'unsupported' as const, reason };
  };

  const isPdf = info.mimeType === 'application/pdf' || name.toLowerCase().endsWith('.pdf');
  const isImage = IMAGE_TYPES.includes(info.mimeType);
  if (!isPdf && !isImage) return unsupported('type_not_supported');
  if (info.size > MAX_BYTES) return unsupported('too_large');

  const apiKey = Deno.env.get('OPENAI_API_KEY');
  if (!apiKey) throw new Error('OPENAI_API_KEY is not configured');

  try {
    const { data: blob, error: dlError } = await sb.storage.from(BUCKET).download(filePath);
    if (dlError || !blob) throw new Error(`download failed: ${dlError?.message}`);
    const bytes = new Uint8Array(await blob.arrayBuffer());

    let pages: PageText[];
    if (isPdf) {
      pages = await pdfPages(bytes);
      if (pages.length > MAX_PAGES) return unsupported('too_large', { pages: pages.length });
      const withText = pages.filter((p) => p.text.trim().length >= SCANNED_PAGE_CHARS);
      if (withText.length === 0) return unsupported('scanned_pdf', { pages: pages.length });
      pages = withText;
    } else {
      pages = [{ page: 1, text: await imageText(bytes, info.mimeType, apiKey) }];
    }

    const chars = pages.reduce((n, p) => n + p.text.length, 0);
    const folder = folderOf(filePath, projectId);
    const documentLine = await describeDocument(pages, name, folder, apiKey);
    const chunks = chunkPages(pages, name, folder, documentLine);
    if (chunks.length === 0) return unsupported('no_text', { pages: pages.length, chars });

    const vectors = await embed(chunks.map((c) => c.embedText), apiKey);

    // Replace, never append: a changed file must not keep its old pieces.
    const { error: delError } = await sb.from('document_chunks').delete().eq('document_id', row.id);
    if (delError) throw new Error(`delete old chunks failed: ${delError.message}`);
    const rows = chunks.map((c, i) => ({
      document_id: row.id,
      project_id: projectId,
      file_path: filePath,
      page: c.page,
      chunk_index: c.chunkIndex,
      content: c.content,
      embedding: `[${vectors[i].join(',')}]`,
      embedding_model: EMBEDDING_MODEL,
    }));
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await sb.from('document_chunks').insert(rows.slice(i, i + 200));
      if (error) throw new Error(`insert chunks failed: ${error.message}`);
    }

    const pageCount = isPdf ? Math.max(...pages.map((p) => p.page)) : 1;
    await setStatus(sb, row.id, {
      status: 'indexed',
      summary: documentLine || null,
      pages: pageCount,
      chars,
      chunk_count: chunks.length,
      indexed_at: new Date().toISOString(),
    });
    return { status: 'indexed' as const, chunks: chunks.length, pages: pageCount };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await setStatus(sb, row.id, { status: 'failed', error: message.slice(0, 500) });
    throw err;
  }
}

/** Drops index rows only for paths that really are gone from storage. */
async function removeMissing(sb: Admin, projectId: string, paths: string[]) {
  let removed = 0;
  for (const filePath of paths) {
    if (typeof filePath !== 'string' || !filePath.startsWith(`projects/${projectId}/`)) continue;
    if (await storageInfo(sb, filePath)) continue;
    const { count } = await sb
      .from('indexed_documents')
      .delete({ count: 'exact' })
      .eq('project_id', projectId)
      .eq('file_path', filePath);
    removed += count ?? 0;
  }
  return { removed };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });

  try {
    const caller = await verifiedCaller(req);
    if (!caller || caller.isAnonymous) return json(req, { error: 'Sign in required' }, 401);

    const rl = await checkRateLimit(req, RATE_LIMIT_SCOPE, RATE_LIMIT_TIERS, true);
    if (!rl.allowed) return json(req, rateLimitedBody(), 429);

    const body = await req.json();
    const projectId = body?.projectId;
    if (!(await callerHasProjectAccess(caller, projectId))) {
      return json(req, { error: 'No access to this project' }, 403);
    }

    const sb = admin();

    if (Array.isArray(body.remove)) {
      return json(req, await removeMissing(sb, projectId, body.remove.slice(0, 500)));
    }

    const filePath = body.filePath;
    if (typeof filePath !== 'string' || !filePath.startsWith(`projects/${projectId}/`) || filePath.includes('..')) {
      return json(req, { error: 'filePath must be inside the project' }, 400);
    }

    return json(req, await indexFile(sb, projectId, filePath, body.force === true));
  } catch (err) {
    console.error('index-document failed:', err);
    return json(req, { error: err instanceof Error ? err.message : 'Unknown error' }, 500);
  }
});
