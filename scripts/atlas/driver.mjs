// Atlas driver: holds one fresh (logged-out) browser context on the debug Chrome
// and takes commands over HTTP, so a journey can be walked step by step.
// Every action is journaled: what was done, a screenshot, and what the screen asks of the user.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const CDP = process.env.ATLAS_CDP || 'http://localhost:9002';
const PORT = Number(process.env.ATLAS_PORT || 5092);
const OUT = process.env.ATLAS_OUT;
const VIEW = process.env.ATLAS_VIEW === 'phone' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
if (!OUT) throw new Error('ATLAS_OUT required');
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.connectOverCDP(CDP);
const context = await browser.newContext({ viewport: VIEW, locale: 'sv-SE', isMobile: VIEW.width < 500, hasTouch: VIEW.width < 500 });
const page = await context.newPage();
const journal = [];
let n = 0;

async function census() {
  return page.evaluate(() => {
    const vis = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const label = (el) => (el.getAttribute('aria-label') || el.innerText || el.value || el.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    const buttons = [...document.querySelectorAll('button, a[href], [role=button], [role=tab], [role=radio], [role=option]')].filter(vis);
    const fields = [...document.querySelectorAll('input:not([type=hidden]), textarea, select, [contenteditable=true]')].filter(vis);
    const primary = buttons.filter((b) => /\bbg-primary\b/.test(b.className || '')).map(label);
    const headings = [...document.querySelectorAll('h1,h2,h3,[role=dialog] h2')].filter(vis).map((h) => h.innerText.trim()).slice(0, 6);
    return {
      url: location.pathname + location.search + location.hash,
      headings,
      buttons: buttons.map(label).filter(Boolean),
      fields: fields.map((f) => ({ type: f.type || f.tagName.toLowerCase(), label: (f.labels?.[0]?.innerText || f.getAttribute('aria-label') || f.placeholder || f.name || '').trim().slice(0, 60) })),
      primary,
      dialog: !!document.querySelector('[role=dialog]'),
    };
  });
}

async function shot(note) {
  n += 1;
  await page.waitForTimeout(600);
  const file = `${String(n).padStart(2, '0')}.png`;
  await page.screenshot({ path: path.join(OUT, file) });
  const c = await census();
  const entry = { n, file, note, at: new Date().toISOString(), ...c };
  journal.push(entry);
  fs.writeFileSync(path.join(OUT, 'journal.json'), JSON.stringify(journal, null, 2));
  return entry;
}

const actions = {
  async goto({ url }) { await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); },
  async click({ text, role, nth, selector, exact }) {
    let loc;
    if (selector) loc = page.locator(selector);
    else if (role) loc = page.getByRole(role, { name: text, exact: !!exact });
    else loc = page.getByText(text, { exact: !!exact });
    await loc.nth(Number(nth || 0)).click({ timeout: 8000 });
    await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
  },
  async fill({ label, selector, value, nth }) {
    const loc = selector ? page.locator(selector) : page.getByLabel(label);
    await loc.nth(Number(nth || 0)).fill(value, { timeout: 8000 });
  },
  async press({ key }) { await page.keyboard.press(key); },
  async type({ value }) { await page.keyboard.type(value, { delay: 30 }); },
  async drag({ x1, y1, x2, y2 }) {
    await page.mouse.move(+x1, +y1); await page.mouse.down();
    await page.mouse.move(+x2, +y2, { steps: 12 }); await page.mouse.up();
  },
  async tap({ x, y }) { await page.mouse.click(+x, +y); },
  async upload({ selector, file }) { await page.locator(selector || 'input[type=file]').first().setInputFiles(file); },
  async wait({ ms }) { await page.waitForTimeout(Number(ms || 1000)); },
  async eval({ js }) { return page.evaluate(js); },
};

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const cmd = u.pathname.slice(1);
  const args = Object.fromEntries(u.searchParams);
  try {
    if (cmd === 'quit') { res.end('bye'); await context.close(); process.exit(0); }
    let out = null;
    if (cmd !== 'look') out = await actions[cmd](args);
    const entry = args.noshot ? await census() : await shot(args.note || `${cmd} ${args.text || args.url || args.label || ''}`.trim());
    res.end(JSON.stringify({ out, ...entry }, null, 1));
  } catch (e) {
    const entry = await shot(`FEL: ${cmd} ${args.text || ''}: ${String(e.message).split('\n')[0]}`).catch(() => ({}));
    res.statusCode = 500;
    res.end(JSON.stringify({ error: String(e.message).split('\n')[0], ...entry }, null, 1));
  }
}).listen(PORT, () => console.log(`atlas driver on :${PORT} → ${OUT}`));
