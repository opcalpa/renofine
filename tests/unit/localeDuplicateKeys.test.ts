/**
 * Locale files: a key written twice in one object is legal JSON, and the
 * second copy silently wins — an edit to the first does nothing. Every
 * object in every locale has each key once.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve('src/i18n/locales');

/** Keys that appear twice in the same object, with the path to it. */
function duplicates(text: string): string[] {
  const found: string[] = [];
  const stack: Set<string>[] = [];
  const names: string[] = [];
  // Whole strings are consumed, so braces inside values ("{{rooms}} rum") are not structure.
  const re = /"((?:[^"\\]|\\.)*)"(\s*:)?|[{}]/g;
  let pending = '';
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m[0].startsWith('"') && !m[2]) continue;
    if (m[0] === '{') {
      stack.push(new Set());
      names.push(pending);
    } else if (m[0] === '}') {
      stack.pop();
      names.pop();
    } else {
      const key = m[1];
      const here = stack[stack.length - 1];
      if (here?.has(key)) found.push([...names.slice(1), key].join('.'));
      here?.add(key);
      pending = key;
    }
  }
  return found;
}

// The locales the app loads (src/i18n/config.ts); de-patch.json is a merge aid, not loaded.
const LOADED = ['en', 'sv', 'de', 'fr', 'es', 'pl', 'uk', 'ro', 'lt', 'et'];

for (const file of LOADED.map((l) => `${l}.json`).filter((f) => fs.existsSync(path.join(DIR, f)))) {
  test(`${file} has each key once per object`, () => {
    assert.deepEqual(duplicates(fs.readFileSync(path.join(DIR, file), 'utf8')), []);
  });
}
