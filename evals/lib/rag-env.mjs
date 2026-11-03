/**
 * Shared setup for the "Fråga dina projektdokument" eval: signs in as the e2e Pro
 * account (never Carl's), finds or creates the eval projects, and uploads the
 * fixture corpus through the same storage path the Filer tab uses.
 *
 * Credentials come from .env.local (E2E_PRO_EMAIL / E2E_PRO_PASSWORD), the same file
 * Playwright reads. Values are never printed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

export function loadEnvLocal() {
  for (const file of ['.env', '.env.local']) {
    const p = path.join(root, file);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  }
}

/** role 'pro' owns the eval projects; 'user' (the Home account) plays the other person in the RLS check. */
export async function signIn(role = 'pro') {
  loadEnvLocal();
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const email = role === 'pro' ? process.env.E2E_PRO_EMAIL : process.env.E2E_USER_EMAIL;
  const password = role === 'pro' ? process.env.E2E_PRO_PASSWORD : process.env.E2E_USER_PASSWORD;
  if (!url || !anon || !email || !password) throw new Error(`VITE_SUPABASE_URL/ANON_KEY and the ${role} e2e credentials must be set in .env.local`);
  const sb = createClient(url, anon, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`sign-in failed: ${error.message}`);
  const { data: profile, error: pErr } = await sb.from('profiles').select('id').eq('user_id', data.user.id).single();
  if (pErr) throw new Error(`profile lookup failed: ${pErr.message}`);
  return { sb, profileId: profile.id, accessToken: data.session.access_token, url, anon };
}

export async function ensureProject(sb, profileId, name) {
  const { data: found } = await sb.from('projects').select('id').eq('owner_id', profileId).eq('name', name).limit(1);
  if (found?.length) return found[0].id;
  const { data, error } = await sb.from('projects').insert({ name, owner_id: profileId }).select('id').single();
  if (error) throw new Error(`create project failed: ${error.message}`);
  return data.id;
}

/** Uploads one local file to projects/{id}/{folder}/{name}, replacing what is there. */
export async function upload(sb, projectId, folder, localPath) {
  // Same rule as src/lib/storageName.ts: storage keys are plain ASCII, so the app
  // stores "Fläkt bruksanvisning.pdf" as "Flakt_bruksanvisning.pdf".
  const name = path.basename(localPath).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  const key = `projects/${projectId}/${folder ? `${folder}/` : ''}${name}`;
  const body = fs.readFileSync(localPath);
  const contentType = name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream';
  const { error } = await sb.storage.from('project-files').upload(key, body, { contentType, upsert: true });
  if (error) throw new Error(`upload ${key} failed: ${error.message}`);
  return key;
}

export async function indexDocument(sb, projectId, filePath, force = false) {
  const { data, error } = await sb.functions.invoke('index-document', { body: { projectId, filePath, force } });
  if (error) {
    const detail = error.context && typeof error.context.text === 'function' ? await error.context.text() : '';
    throw new Error(`index-document ${filePath}: ${error.message} ${detail}`);
  }
  return data;
}

export function anonClient() {
  loadEnvLocal();
  return createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
}

/** The same embedding index-document stores, for querying search_document_chunks directly. */
export async function embedQuery(text) {
  loadEnvLocal();
  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({ model: 'text-embedding-3-small', input: text }),
  });
  if (!res.ok) throw new Error(`embeddings ${res.status}: ${await res.text()}`);
  return `[${(await res.json()).data[0].embedding.join(',')}]`;
}

export const CORPUS_DIR = path.join(root, 'evals/corpus/rag');
