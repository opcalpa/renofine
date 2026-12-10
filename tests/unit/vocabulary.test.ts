/**
 * Ordlistan (omdömesmodellen 10 dec, Carl: kör): one verb per action, in every language. Swedish is the trade's own
 * word, English follows what professional tools say. Each rule below counts the strings that break it today; the
 * ceiling may only go down. A new string that breaks a rule turns this red: pick the word from the list instead.
 *
 *   Lägg till · Add          a new row or thing in a list
 *   Lägg in · Add            a file, a photo, a drawing taken in
 *   Sätt in · Insert         built into a wall (a door, a window)
 *   Ta bort · Remove         out of the drawing or the list, and Ångra brings it back
 *   Radera · Delete          gone for good, no Ångra
 *   Ändra · Edit             a value changed (not Redigera)
 *   Markera · Select         things picked out on the drawing or in a list
 *   Välj · Choose            one option among several
 *   Byt mot… · Replace with… one thing for another
 *   Detaljer · Details       the thing's own panel (not Egenskaper)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

type Tree = { [k: string]: string | Tree };
const flat = (tree: Tree, prefix = ''): Record<string, string> =>
  Object.entries(tree).reduce<Record<string, string>>((out, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return typeof v === 'string' ? { ...out, [key]: v } : { ...out, ...flat(v, key) };
  }, {});
const sv = flat(JSON.parse(readFileSync('src/i18n/locales/sv.json', 'utf8')));
const en = flat(JSON.parse(readFileSync('src/i18n/locales/en.json', 'utf8')));

interface Rule {
  name: string;
  breaks: (svText: string, enText: string | undefined) => boolean;
  ceiling: number;
}

// Ceilings, 10 dec 2026. Only ever lower them.
const RULES: Rule[] = [
  { name: 'Sätt in is Insert', breaks: (s, e) => s.startsWith('Sätt in') && !!e && !e.startsWith('Insert'), ceiling: 0 },
  { name: 'Byt mot is Replace with', breaks: (s, e) => s.startsWith('Byt mot') && !!e && !e.startsWith('Replace'), ceiling: 0 },
  { name: 'Ta bort is Remove', breaks: (s, e) => s.startsWith('Ta bort') && !!e && /^Delete/.test(e), ceiling: 36 },
  { name: 'Radera is Delete', breaks: (s, e) => s.startsWith('Radera') && !!e && !e.startsWith('Delete'), ceiling: 0 },
  { name: 'Ändra, not Redigera', breaks: (s) => s.startsWith('Redigera'), ceiling: 29 },
  { name: 'Detaljer, not Egenskaper', breaks: (s) => s.startsWith('Egenskaper'), ceiling: 2 },
  { name: 'Välj is Choose', breaks: (s, e) => s.startsWith('Välj') && !!e && /^(Select|Pick)\b/.test(e), ceiling: 96 },
];

test('the UI says one word per action (ordlistan)', () => {
  const over: string[] = [];
  for (const rule of RULES) {
    const hits = Object.keys(sv).filter((k) => typeof sv[k] === 'string' && rule.breaks(sv[k], en[k]));
    if (hits.length > rule.ceiling) over.push(`${rule.name}: ${hits.length}, above its ceiling ${rule.ceiling}\n    ${hits.slice(0, 8).join('\n    ')}`);
    if (hits.length < rule.ceiling) over.push(`${rule.name}: ${hits.length}, below its ceiling ${rule.ceiling}: lower the ceiling in this file`);
  }
  assert.deepEqual(over, []);
});
