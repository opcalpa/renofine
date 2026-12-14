// Fotoparen för Gotlandsgatan-klonen (dom 14 dec steg 0): Gå runt i ögonhöjd åt fotots håll + väggvyn mot samma vägg.
// node evals/fotopar-gotlandsgatan.mjs <utmapp> [only3d]   (debug-Chrome på 9002 inloggad som +pmfull, klonen delad dit 14 dec)
import { chromium } from 'playwright';
const OUT = process.argv[2];
const b = await chromium.connectOverCDP('http://localhost:9002');
const p = await b.contexts()[0].newPage();
await p.setViewportSize({ width: 1440, height: 900 });
await p.goto('http://localhost:5002/projects/10502785-1846-4c5d-835f-74db7e1eaf20?tab=spaceplanner&subtab=floorplan');
await p.waitForFunction(() => (window.__rfEditorDebug?.getShapes?.() ?? []).some((s) => s.type === 'room'), null, { timeout: 60000 });
const data = await p.evaluate(() => {
  const d = window.__rfEditorDebug; const px = d.getScale().pixelsPerMm || 0.1;
  const sh = d.getShapes();
  const rooms = {};
  for (const r of sh.filter((s) => s.type === 'room')) {
    const xs = r.coordinates.points.map((q) => q.x / px), ys = r.coordinates.points.map((q) => q.y / px);
    rooms[r.name] = { id: r.id, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...ys), maxZ: Math.max(...ys) };
  }
  const walls = sh.filter((s) => s.type === 'wall' && typeof s.coordinates?.x1 === 'number').map((w) => ({ id: w.id, x1: w.coordinates.x1 / px, y1: w.coordinates.y1 / px, x2: w.coordinates.x2 / px, y2: w.coordinates.y2 / px }));
  return { rooms, walls };
});
console.log(JSON.stringify(data.rooms));
const R = data.rooms;
const k = R['KÖK'], v = R['VARDAGSRUM'], s = R['SOVRUM'];
const mid = (a, b) => (a + b) / 2;
const shots = [
  { name: '08-kok', from: [k.minX + 350, 1550, mid(k.minZ, k.maxZ) + 150], at: [k.maxX, 1450, mid(k.minZ, k.maxZ)], room: k, side: 'east' },
  { name: '10-vardagsrum', from: [v.maxX - 600, 1450, v.minZ + 700], at: [v.minX + 900, 1100, v.maxZ], room: v, side: 'south' },
  { name: '11-vardagsrum', from: [v.maxX - 500, 1450, mid(v.minZ, v.maxZ)], at: [v.minX, 1300, v.minZ + 0.35 * (v.maxZ - v.minZ)], room: v, side: 'west' },
  { name: '13-sovrum', from: [s.maxX - 1300, 1500, mid(s.minZ, s.maxZ) + 300], at: [s.minX, 1400, mid(s.minZ, s.maxZ)], room: s, side: 'west' },
];
await p.evaluate((id) => window.__rfEditorDebug.getUi().setSelectedShapeIds?.([id]), R['KÖK'].id);
await p.getByTestId('view-walk').click();
await p.getByTestId('3d-loading').waitFor({ state: 'hidden', timeout: 60000 }).catch(() => {});
await p.waitForTimeout(5000);
await p.mouse.move(1430, 890);
for (const sh of shots) {
  await p.evaluate(({ from, at }) => window.__rf3dScene.lookFrom(from, at), sh);
  await p.waitForTimeout(800);
  // Turn as a hand does (the walk keeps its own heading): drag until the point looked at is mid-picture, in front.
  const box = (await p.locator('canvas').last().boundingBox());
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const where = () => p.evaluate(([x, y, z]) => { const S = window.__rf3dScene; const a = S.screenAt(x, y, z), b = S.screenAt(x, y + 1000, z); return { x: a.x, front: b.y < a.y }; }, sh.at);
  const drag = async (dx) => { await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + dx, cy, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(120); };
  for (let i = 0; i < 45; i++) { const w = await where(); if (w.front && Math.abs(w.x - box.width / 2) < box.width / 3) break; await drag(40); }
  let step = 6;
  for (let i = 0; i < 80; i++) {
    const w = await where(); const off = w.x - box.width / 2;
    if (Math.abs(off) < 15) break;
    await drag(off > 0 ? step : -step);
    const w2 = await where(); if (Math.abs(w2.x - box.width / 2) > Math.abs(off)) step = -step;
  }
  await p.mouse.move(box.x + box.width - 5, box.y + box.height - 5);
  await p.waitForTimeout(1200);
  console.log(sh.name, JSON.stringify(await p.evaluate(() => window.__rf3dScene.camera().map((v) => v | 0))));
  await p.screenshot({ path: `${OUT}/${sh.name}-3d.png`, clip: { x: 80, y: 56, width: 1360, height: 844 } });
}
if (process.argv[3] === 'only3d') { await p.close(); await b.close(); process.exit(0); }
// Wall view of the same wall: the wall nearest the middle of that side of the room.
await p.getByTestId('view-plan').click();
await p.waitForFunction(() => !!window.__rfEditorDebug?.getUi, null, { timeout: 30000 });
await p.waitForTimeout(1500);
for (const sh of shots) {
  const r = sh.room;
  const target = { east: [r.maxX, mid(r.minZ, r.maxZ)], west: [r.minX, mid(r.minZ, r.maxZ)], south: [mid(r.minX, r.maxX), r.maxZ], north: [mid(r.minX, r.maxX), r.minZ] }[sh.side];
  const horiz = sh.side === 'north' || sh.side === 'south';
  const wall = data.walls
    .filter((w) => (horiz ? Math.abs(w.y1 - w.y2) < 50 : Math.abs(w.x1 - w.x2) < 50))
    .map((w) => ({ w, d: Math.hypot(mid(w.x1, w.x2) - target[0], mid(w.y1, w.y2) - target[1]) - Math.hypot(w.x2 - w.x1, w.y2 - w.y1) / 2 }))
    .sort((a, b) => a.d - b.d)[0]?.w;
  await p.evaluate(({ roomShapeId, wallId }) => window.__rfEditorDebug.getUi().setElevationRequest({ roomShapeId, wallId }), { roomShapeId: r.id, wallId: wall?.id });
  await p.waitForTimeout(3500);
  await p.screenshot({ path: `${OUT}/${sh.name}-vagg.png`, clip: { x: 80, y: 56, width: 1360, height: 844 } });
  await p.getByTestId('view-plan').click();
  await p.waitForFunction(() => !!window.__rfEditorDebug?.getUi, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
}
await p.close(); await b.close();
