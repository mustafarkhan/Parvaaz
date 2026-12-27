// Bakes the CC BY source models into public/models. Needs the dev server and playwright-core:
//   node tools/bake/bake_models.mjs <source-dir> [names...]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const GEAR = 'shassi|stoika|lestnica|stvorka|STVORKA';
// nose: rough [x, z] direction of the nose in the source file. length: real overall length in metres.
export const MODELS = {
  'su-34': { src: 'su34', noseX: true, nose: [0, 1], length: 23.34, cutY: -0.62, dropRed: 0.4 },
  'su-27': { src: 'su27', noseX: true, nose: [-1, 0.03], length: 21.9, drop: GEAR, dropRed: 0.6, redStores: 1, shut: { match: 'kabina_fonar', deg: -27, hingeY: 2.1 }, grade: { sat: 0.42, gain: 0.92 } },
  'mig-29': { src: 'mig29', noseX: true, nose: [-1, 0.75], length: 17.32, cutY: -0.85, redStores: 1, grade: { sat: 0.6, gain: 0.8 } },
  'mig-31': { src: 'mig31', noseX: true, nose: [-1, 0.6], length: 22.69, grade: { sat: 0.35, gain: 0.95 } },
  'tu-22m': { src: 'tu22m', noseX: true, nose: [-1, -0.55], length: 42.46, drop: 'stoika|stvorka|Torus' },
  'su-25': { src: 'su25', noseX: true, nose: [0, 1], length: 15.53, cutY: -1.2, grade: { sat: 0.28, gain: 0.72, mix: [0.52, 0.55, 0.42], amount: 0.35 } },
  gripen: { src: 'gripen', noseX: true, nose: [-1, 0.8], length: 14.9 },
  'mirage-2000': { src: 'mirage2000', noseX: true, nose: [-1, 0.85], length: 14.36, grade: { sat: 0.8, gain: 0.8 } },
  'b-2': { src: 'b2', noseX: true, nose: [-1, -0.28], length: 21.03, cutY: 0.0, drop: 'B2Gomi|B2Misil|B2FusePu', grade: { sat: 0.12, gain: 1.05 } },
  'units/burke': { src: 'burke', nose: [0, 1], exact: true, length: 155.3, keepY: true, rough: 0.7, metal: 0.15, grade: { sat: 0.9, gain: 1.35 } },
  // The missile file holds six rounds side by side; `pick` is the x range of one.
  'weapons/short': { src: 'missiles', nose: [0, 1], exact: true, pick: [11.5, 21], length: 3.0 },
  'weapons/long': { src: 'missiles', nose: [0, 1], exact: true, pick: [2.2, 11.5], length: 4.1 },
  'weapons/strake': { src: 'missiles', nose: [0, 1], exact: true, pick: [-6.5, 1.2], length: 3.4 },
  'weapons/cruise': { src: 'missiles', nose: [0, 1], exact: true, pick: [-19.5, -7], length: 4.6 },
  'weapons/medium': { src: 'missiles', nose: [0, 1], exact: true, pick: [-28.8, -20.5], length: 3.66, grade: { sat: 0.1, gain: 1.5 } },
};

const [dir, ...only] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
page.on('console', (m) => m.text().startsWith('lid') && console.log(m.text()));
page.on('pageerror', (e) => console.log('page error', e.message));
await page.goto('http://127.0.0.1:5173/tools/bake/bake.html');
await page.waitForFunction('window.ready');
for (const [name, cfg] of Object.entries(MODELS)) {
  if (only.length && !only.includes(name)) continue;
  const src = '/' + path.relative(process.cwd(), path.join(dir, cfg.src + '.glb'));
  const { b64, info } = await page.evaluate(([u, c]) => window.bake(u, c), [src, cfg]);
  const out = path.join('public/models', name + '.glb');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  console.log(name, (fs.statSync(out).size / 1e6).toFixed(1) + 'MB', JSON.stringify(info));
}
await browser.close();
