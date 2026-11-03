/**
 * Nattprov 3 nov: a project named with an <a> tag became a red "Logga in här" button in an email from
 * hello@renofine.com. Every user value in an email goes through escapeHtml; the From name through safeSenderName.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, safeSenderName } from '../../supabase/functions/_shared/escapeHtml';

test('a link in a project name is shown as text, not as a link', () => {
  const name = 'Lind <a href="https://example.com/login" style="background:red">Logga in här</a>';
  const out = escapeHtml(name);
  assert.ok(!out.includes('<a'));
  assert.equal(out, 'Lind &lt;a href=&quot;https://example.com/login&quot; style=&quot;background:red&quot;&gt;Logga in här&lt;/a&gt;');
});

test('ordinary names, quotes and ampersands survive readable', () => {
  assert.equal(escapeHtml('Marek Bygg & Plattsättning AB'), 'Marek Bygg &amp; Plattsättning AB');
  assert.equal(escapeHtml("Annas 'kök'"), 'Annas &#39;kök&#39;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
});

test('the sender name cannot add an address or a header', () => {
  assert.equal(safeSenderName('Evil <ceo@bank.se>\r\nBcc: x@y.z'), 'Evil ceo@bank.seBcc: x@y.z');
  assert.equal(safeSenderName('"Marek"'), 'Marek');
  assert.equal(safeSenderName('  '), 'Renofine');
});
