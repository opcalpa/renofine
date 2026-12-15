import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waitingEntries } from '../../src/components/project/overview/waitingEntries.ts';

type Input = Parameters<typeof waitingEntries>[0];
const card = (id: string, ...kinds: string[]) => ({ id, parts: kinds.map((kind, i) => ({ id: `${id}${i}`, kind })) }) as unknown as Input['cards'][number];
const approval = { id: 'a1', kind: 'ata', title: 'Extra uttag', amount: 4800 } as unknown as Input['approvals'][number];
const invoice = { id: 'i1', vendor_name: 'Golv AB' } as unknown as Input['invoices'][number];

test('someone standing still on site comes before the customer\'s yes, money and reports', () => {
  const entries = waitingEntries({ cards: [card('hours', 'hours'), card('ask', 'question')], approvals: [approval], invoices: [invoice], pendingOrders: 1 });
  assert.deepEqual(entries.map((e) => e.key), ['field-ask', 'ata-a1', 'invoice-i1', 'field-hours', 'orders']);
});

test('a purchase already in a report is not counted twice', () => {
  const entries = waitingEntries({ cards: [card('buy', 'purchase')], approvals: [], invoices: [], pendingOrders: 1 });
  assert.deepEqual(entries.map((e) => e.key), ['field-buy']);
});

test('nothing waiting gives nothing', () => {
  assert.deepEqual(waitingEntries({ cards: [], approvals: [], invoices: [], pendingOrders: 0 }), []);
});
