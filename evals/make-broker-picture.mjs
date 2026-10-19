#!/usr/bin/env node
/**
 * A synthetic broker's plan for e2e (e2e/fixtures/maklarbild-tre-rum.png): black walls, the
 * grey floor tone, windows as white gaps with two grey glass lines (the Killinge pattern that
 * let rooms run out), doors as gaps the floor runs through. No text: the e2e answers the
 * vision model's names itself.
 *   node evals/make-broker-picture.mjs
 */
import fs from 'node:fs';
import { encode } from 'fast-png';

const W = 600, H = 500, PAPER = 241, FLOOR = 206, WALL = 1, WHITE = 255, GLASS = 181;
const g = new Uint8Array(W * H).fill(PAPER);
const rect = (x0, y0, x1, y1, v) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y * W + x] = v; };
rect(60, 60, 540, 440, FLOOR);
// Outer walls, 10 px.
rect(50, 50, 550, 59, WALL); rect(50, 441, 550, 450, WALL); rect(50, 50, 59, 450, WALL); rect(541, 50, 550, 450, WALL);
// Inner walls with door gaps the floor runs through.
rect(295, 60, 304, 440, WALL); rect(295, 220, 304, 270, FLOOR);
rect(305, 245, 540, 254, WALL); rect(400, 245, 450, 254, FLOOR);
// Windows: white in the wall, two glass lines along it.
const windowH = (x0, x1, y0) => { rect(x0, y0, x1, y0 + 9, WHITE); rect(x0, y0 + 4, x1, y0 + 4, GLASS); rect(x0, y0 + 5, x1, y0 + 5, FLOOR); };
const windowV = (y0, y1, x0) => { rect(x0, y0, x0 + 9, y1, WHITE); rect(x0 + 4, y0, x0 + 4, y1, GLASS); rect(x0 + 5, y0, x0 + 5, y1, FLOOR); };
windowV(140, 240, 50); windowH(120, 230, 50); windowH(380, 480, 50); windowV(300, 400, 541); windowH(140, 240, 441);
const rgba = new Uint8Array(W * H * 4);
for (let i = 0; i < W * H; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = g[i]; rgba[i * 4 + 3] = 255; }
fs.writeFileSync(new URL('../e2e/fixtures/maklarbild-tre-rum.png', import.meta.url), encode({ width: W, height: H, data: rgba, channels: 4, depth: 8 }));
console.log('wrote e2e/fixtures/maklarbild-tre-rum.png');
