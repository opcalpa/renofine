/**
 * "Fråga dina projektdokument" (2026-11-03): the chunker decides what a search can
 * find and which page an answer cites. These pin the promises in
 * docs/rag-projektdokument-2026-11.md § 3.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunkPages, contextPrefix, MAX_CHARS } from '../../supabase/functions/_shared/chunkPages';

const para = (n: number, word = 'kakel') => Array.from({ length: n }, (_, i) => `${word} ${i}.`).join(' ');

test('a piece never crosses a page, so every citation has one page', () => {
  const chunks = chunkPages(
    [{ page: 1, text: para(50) }, { page: 2, text: para(50, 'fläkt') }],
    'a.pdf', '/',
  );
  assert.ok(chunks.length >= 2);
  for (const c of chunks) {
    if (c.page === 1) assert.ok(!c.content.includes('fläkt'));
    if (c.page === 2) assert.ok(!c.content.includes('kakel'));
  }
});

test('no piece is longer than the cap, and long text is cut with overlap', () => {
  const text = Array.from({ length: 30 }, (_, i) => `Stycke ${i}. ${para(40)}`).join('\n\n');
  const chunks = chunkPages([{ page: 3, text }], 'a.pdf', '/');
  assert.ok(chunks.length > 1);
  for (const c of chunks) assert.ok(c.content.length <= MAX_CHARS, `piece of ${c.content.length}`);
  // Overlap: the end of piece n reappears at the start of piece n+1.
  const lastWords = chunks[0].content.split(/\s+/).slice(-3).join(' ');
  assert.ok(chunks[1].content.includes(lastWords));
});

test('a table row is never split in the middle', () => {
  const rows = Array.from({ length: 200 }, (_, i) => `Art.nr 4711-${i}  Kakel 20x20  12 st  480,00`).join('\n');
  const chunks = chunkPages([{ page: 1, text: rows }], 'offert.pdf', '/');
  for (const c of chunks) {
    for (const line of c.content.split('\n')) {
      if (line.startsWith('Art.nr')) assert.match(line, /480,00$/);
    }
  }
});

test('a scrap shorter than a sentence joins its neighbour instead of standing alone', () => {
  const chunks = chunkPages([{ page: 1, text: `Sida 1\n\n${para(10)}` }], 'a.pdf', '/');
  assert.equal(chunks.length, 1);
  assert.ok(chunks[0].content.startsWith('Sida 1'));
});

test('the embedded text carries file, folder and page; the shown text does not', () => {
  const [c] = chunkPages([{ page: 14, text: 'Produkten har 5 års garanti på motorn.' }], 'Fläkt bruksanvisning.pdf', 'Kök');
  assert.equal(c.content, 'Produkten har 5 års garanti på motorn.');
  assert.ok(c.embedText.startsWith('Fläkt bruksanvisning.pdf · Kök · sida 14'));
  assert.equal(contextPrefix('a.pdf', '/', 2), 'a.pdf · sida 2');
});

test('an empty page gives no piece', () => {
  assert.deepEqual(chunkPages([{ page: 1, text: '  \n\n ' }], 'a.pdf', '/'), []);
});

test('a document line goes in front of every embedded piece, never into the shown text', () => {
  const chunks = chunkPages([{ page: 1, text: 'Art 211 Offertpris I etap 60 % 111 750,00' }, { page: 2, text: 'Moms 25 % 22 360,00 kr att betala.' }], 'Faktura3307.pdf', '/', 'Faktura från elfirma, etapp 1 av elarbetet.');
  for (const c of chunks) {
    assert.ok(c.embedText.startsWith('Faktura från elfirma, etapp 1 av elarbetet.\nFaktura3307.pdf'));
    assert.ok(!c.content.includes('elfirma'));
  }
});
