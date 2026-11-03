/**
 * The checks ask-documents makes on the model's answer, in code rather than in trust.
 * docs/rag-projektdokument-2026-11.md § 5. Pure: tests/unit runs it under Node.
 */

export interface RetrievedChunk {
  chunk_id: string;
  document_id: string;
  file_path: string;
  file_name: string;
  document_line?: string | null;
  page: number;
  content: string;
}

export interface ModelAnswer {
  found?: boolean;
  answer?: string;
  hint?: string | null;
  citations?: { n?: number; quote?: string }[];
}

export interface VerifiedCitation {
  n: number;
  chunk_id: string;
  file_path: string;
  file_name: string;
  page: number;
  quote: string;
}

/** Lower case, one space, typographic quotes and dashes folded: PDF text and model output differ there. */
function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/­/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function quoteIsInChunk(quote: string, content: string): boolean {
  const q = fold(quote).replace(/^[.…\s]+|[.…\s]+$/g, '');
  if (q.length < 8) return false;
  return fold(content).includes(q);
}

/**
 * Keeps only citations whose quote appears word for word in the piece they point at,
 * renumbers them 1…k in order of first use, rewrites the [n] marks in the answer, and
 * drops marks that lost their source. No surviving citation → not found.
 */
export function verifyCitations(
  model: ModelAnswer,
  chunks: RetrievedChunk[],
): { found: boolean; answer: string; hint: string | null; citations: VerifiedCitation[] } {
  const hint = typeof model.hint === 'string' && model.hint.trim() ? model.hint.trim().slice(0, 200) : null;
  const notFound = { found: false, answer: '', hint, citations: [] as VerifiedCitation[] };
  if (!model.found || typeof model.answer !== 'string' || !model.answer.trim()) return notFound;

  const valid = new Map<number, { quote: string; chunk: RetrievedChunk }>();
  for (const c of model.citations ?? []) {
    const n = Number(c?.n);
    const chunk = Number.isInteger(n) ? chunks[n - 1] : undefined;
    if (!chunk || typeof c.quote !== 'string') continue;
    if (!quoteIsInChunk(c.quote, chunk.content)) continue;
    if (!valid.has(n)) valid.set(n, { quote: c.quote.trim(), chunk });
  }
  if (valid.size === 0) return notFound;

  const order: number[] = [];
  for (const m of model.answer.matchAll(/\[(\d+)\]/g)) {
    const n = Number(m[1]);
    if (valid.has(n) && !order.includes(n)) order.push(n);
  }
  for (const n of valid.keys()) if (!order.includes(n)) order.push(n);
  const renumber = new Map(order.map((n, i) => [n, i + 1]));

  const answer = model.answer
    .replace(/\[(\d+)\]/g, (_, d) => (renumber.has(Number(d)) ? `[${renumber.get(Number(d))}]` : ''))
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const citations = order.map((n) => {
    const { quote, chunk } = valid.get(n)!;
    return {
      n: renumber.get(n)!,
      chunk_id: chunk.chunk_id,
      file_path: chunk.file_path,
      file_name: chunk.file_name,
      page: chunk.page,
      quote,
    };
  });
  return { found: true, answer, hint: null, citations };
}

/** "Mitt personnummer är 19800101-1234" → "… ÅÅÅÅMMDD-XXXX" before the question is stored. */
export function maskPersonalNumbers(text: string): string {
  return text.replace(/\b(\d{6}|\d{8})[-+]?\d{4}\b/g, 'ÅÅÅÅMMDD-XXXX');
}
