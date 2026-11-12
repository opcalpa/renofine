import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jobTitleFromText, withPinLine } from '@/components/project/overview/quickSendText';

test('a pin on an empty text starts line 1', () => {
  assert.equal(withPinLine('', 1), '1 ');
});

test('a pin after written text opens the next numbered line', () => {
  assert.equal(withPinLine('1 Byt kranen  ', 2), '1 Byt kranen\n2 ');
});

test('a number the text already has is not written again', () => {
  assert.equal(withPinLine('1. Riv\n2) Spackla', 2), '1. Riv\n2) Spackla');
});

test('the title is the first line with words, without its number', () => {
  assert.equal(jobTitleFromText('\n1 Byt kranen\n2 Fogen', 'x'), 'Byt kranen');
  assert.equal(jobTitleFromText('1 ', 'Jobb enligt foto'), 'Jobb enligt foto');
});

test('a long first line is cut at 60 characters', () => {
  const title = jobTitleFromText('a'.repeat(80), 'x');
  assert.equal(title.length, 60);
  assert.ok(title.endsWith('…'));
});
