/**
 * "Fråga dina projektdokument" (2026-11-03): the server checks every citation instead of
 * trusting the model. docs/rag-projektdokument-2026-11.md § 5.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyCitations, quoteIsInChunk, maskPersonalNumbers, type RetrievedChunk } from '../../supabase/functions/_shared/askDocuments';

const chunk = (content: string, page = 4): RetrievedChunk => ({
  chunk_id: `c${page}`, document_id: 'd', file_path: 'projects/p/Kok/Flakt.pdf', file_name: 'Flakt.pdf', page, content,
});
const manual = chunk('GARANTI\nProdukten har 5 års garanti på motorn och 2 års garanti på övriga komponenter, räknat från inköpsdagen.');
const offer = chunk('Fog: Mapei Ultracolor Plus 111 silvergrå.', 1);

test('a word-for-word quote survives, with file and page', () => {
  const r = verifyCitations({ found: true, answer: 'Motorn har 5 års garanti [1].', citations: [{ n: 1, quote: '5 års garanti på motorn' }] }, [manual]);
  assert.equal(r.found, true);
  assert.equal(r.citations[0].page, 4);
  assert.equal(r.citations[0].file_name, 'Flakt.pdf');
});

test('a paraphrased quote is dropped, and with no source left the answer is "not found"', () => {
  const r = verifyCitations({ found: true, answer: 'Motorn har fem års garanti [1].', citations: [{ n: 1, quote: 'fem års garanti för motorn' }] }, [manual]);
  assert.equal(r.found, false);
  assert.equal(r.answer, '');
});

test('a quote pointing at the wrong piece does not count', () => {
  const r = verifyCitations({ found: true, answer: 'Fogen är silvergrå [1].', citations: [{ n: 1, quote: 'Mapei Ultracolor Plus 111 silvergrå' }] }, [manual, offer]);
  assert.equal(r.found, false);
});

test('surviving citations are renumbered in order of use and dead marks vanish', () => {
  const r = verifyCitations({
    found: true,
    answer: 'Fogen är silvergrå [2], motorn har 5 år [1] och färgen är vit [3].',
    citations: [{ n: 1, quote: '5 års garanti på motorn' }, { n: 2, quote: 'Mapei Ultracolor Plus 111 silvergrå' }, { n: 3, quote: 'vit matt väggfärg överallt' }],
  }, [manual, offer]);
  assert.equal(r.answer, 'Fogen är silvergrå [1], motorn har 5 år [2] och färgen är vit.');
  assert.deepEqual(r.citations.map((c) => c.page), [1, 4]);
});

test('quotes match across case, line breaks and typographic dashes', () => {
  assert.ok(quoteIsInChunk('garanti\npå motorn och 2 års', manual.content));
  assert.ok(quoteIsInChunk('Produkten har 5 års garanti…', manual.content));
  assert.ok(!quoteIsInChunk('års', manual.content), 'too short to prove anything');
});

test('found=false keeps the hint and nothing else', () => {
  const r = verifyCitations({ found: false, answer: 'gissning', hint: 'en bruksanvisning eller ett garantibevis', citations: [{ n: 1, quote: '5 års garanti på motorn' }] }, [manual]);
  assert.deepEqual(r, { found: false, answer: '', hint: 'en bruksanvisning eller ett garantibevis', citations: [] });
});

test('personal numbers are masked before a question is stored', () => {
  assert.equal(maskPersonalNumbers('Mitt nr är 19800101-1234, och 800101+1234'), 'Mitt nr är ÅÅÅÅMMDD-XXXX, och ÅÅÅÅMMDD-XXXX');
  assert.equal(maskPersonalNumbers('Faktura 4711 på 61 911 kr'), 'Faktura 4711 på 61 911 kr');
});
