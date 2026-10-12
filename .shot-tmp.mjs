import { chromium } from '@playwright/test';
const b = await chromium.launch();
for (const [name, vp, mobile] of [['desktop',{width:1440,height:900},false],['mobile',{width:390,height:844},true]]) {
  const ctx = await b.newContext({ viewport: vp, isMobile: mobile, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.goto('https://renofine.com/', { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: process.argv[2] + `/landing-${name}.png`, fullPage: true });
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  console.log(name, 'height', h);
  await ctx.close();
}
await b.close();
