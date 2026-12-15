import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeNav, projectNav, type ProjectNavPage, type ProjectNavRole } from '../../src/components/project/projectNav.ts';

const nav = (role: ProjectNavRole, blocked: string[] = [], isQuotePhase = false) =>
  projectNav({ role, isQuotePhase, isPageBlocked: (p: ProjectNavPage) => blocked.includes(p.id) });
const ids = (role: ProjectNavRole, blocked?: string[], quote?: boolean) => nav(role, blocked, quote).map((g) => g.id);

test('every role has at most five choices, all of them reachable', () => {
  assert.deepEqual(ids('firm'), ['overview', 'work', 'drawing', 'economy', 'more']);
  assert.deepEqual(ids('homeowner'), ['overview', 'work', 'drawing', 'economy', 'more']);
  assert.deepEqual(ids('customer'), ['customerHome', 'messages', 'economy', 'drawing', 'files']);
  assert.deepEqual(ids('planningContributor'), ['planning']);
});

test('a page a person may not open is nowhere in the menu', () => {
  const groups = nav('firm', ['budget', 'quotes', 'invoices', 'purchases', 'team']);
  const pages = groups.flatMap((g) => g.pages.map((p) => p.id));
  assert.ok(!pages.includes('budget') && !pages.includes('team'));
  // One page left in Ekonomi: the choice says that page's name.
  assert.equal(groups.find((g) => g.id === 'economy')?.labelKey, 'nav.mobileNav.time');
  assert.equal(nav('firm', ['budget', 'quotes', 'invoices', 'purchases', 'time']).some((g) => g.id === 'economy'), false);
});

test('Mer is there only when the pages do not fit', () => {
  const guest = ['budget', 'quotes', 'invoices', 'purchases', 'time', 'messages', 'rooms', 'team', 'sharing', 'inspections'];
  assert.deepEqual(ids('homeowner', guest), ['overview', 'work', 'drawing', 'files']);
});

test('Arbeten opens on planning while the job is quoted, on the list afterwards', () => {
  assert.equal(nav('firm', [], true)[1].main?.id, 'planning');
  assert.equal(nav('firm', [], false)[1].main?.id, 'tasks');
});

test('the page you are on is marked, and a page outside the menu belongs to the first choice', () => {
  const firm = nav('firm');
  assert.equal(activeNav(firm, 'invoices', null).group?.id, 'economy');
  assert.equal(activeNav(firm, 'chat', null).group?.id, 'more');
  assert.equal(activeNav(firm, 'spaceplanner', 'rooms').page?.id, 'rooms');
  assert.equal(activeNav(firm, 'spaceplanner', 'floorplan').group?.id, 'drawing');
  assert.equal(activeNav(nav('customer'), 'tasks', null).group?.id, 'customerHome');
});
