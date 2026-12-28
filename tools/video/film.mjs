/**
 * Films the demo video straight from the game, one frame at a time, so it is smooth on any computer.
 *
 *   node tools/video/film.mjs check open,merge     contact sheet of each shot
 *   node tools/video/film.mjs shoot open,merge     encode shots at 1080p60 into OUT
 *   python3 tools/video/music.py OUT/music.wav     make the score and sound effects
 *   node tools/video/film.mjs cut                  join shots and music.wav into parvaaz-demo.mp4
 *
 * Needs the dev server on port 5173, Google Chrome, and `playwright-core` and `mp4-muxer` in NODE_LIBS.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.OUT ?? path.join(here, 'out');
const need = createRequire(path.join(process.env.NODE_LIBS ?? here, 'x.js'));
const { chromium } = need('playwright-core');
const [mode, list] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('[page]', e.message.slice(0, 300)));
await page.exposeFunction('saveFile', (name, b64, append) => {
  const buf = Buffer.from(b64, 'base64');
  const file = path.join(OUT, path.basename(name));
  if (append) fs.appendFileSync(file, buf);
  else fs.writeFileSync(file, buf);
});

if (mode === 'cut') {
  const timeline = JSON.parse(fs.readFileSync(path.join(here, 'timeline.json')));
  await page.goto('http://127.0.0.1:5173/README-none.html').catch(() => {});
  await page.setContent('<html></html>');
  await page.addScriptTag({ path: path.join(process.env.NODE_LIBS ?? here, 'node_modules/mp4-muxer/build/mp4-muxer.js') });
  await page.addScriptTag({ path: path.join(here, 'cut.js') });
  await page.exposeFunction('readFile', (name) => fs.readFileSync(path.join(OUT, path.basename(name))).toString('base64'));
  console.log(await page.evaluate((t) => window.cutFilm(t), timeline));
} else {
  await page.goto('http://127.0.0.1:5173/');
  await page.waitForTimeout(6000);
  await page.addScriptTag({ path: path.join(here, 'shots.js') });
  await page.addScriptTag({ path: path.join(here, 'script.js') });
  await page.click('#btn-resume', { timeout: 20000 });
  for (const item of list.split(',')) {
    const t0 = Date.now();
    // "navy@1.2" also saves the full picture at 1.2 seconds.
    const [name, ...stills] = item.split('@');
    const info = await Promise.race([
      page.evaluate(([n, m, st]) => window.filmShot(n, m, st), [name, mode, stills.map(Number)]),
      new Promise((r) => setTimeout(r, mode === 'shoot' ? 150000 : 40000, null)),
    ]);
    if (!info) {
      console.log(name, 'got stuck');
      process.exit(1);
    }
    console.log(name, JSON.stringify(info), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
}
await browser.close();
