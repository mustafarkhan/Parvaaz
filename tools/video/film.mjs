/**
 * Films the demo video straight from the game, one frame at a time, so it is smooth on any computer.
 *
 *   node tools/video/film.mjs check open,merge     contact sheet of each shot
 *   node tools/video/film.mjs draft open,merge     the same as shoot, soft and quick, to judge timing and cameras
 *   node tools/video/film.mjs shoot open,merge     encode shots at 1080p60 into OUT
 *   node tools/video/film.mjs shoot rest           encode the shots of the film that are missing or whose script changed
 *   python3 tools/video/music.py OUT/music.wav     make the score and sound effects
 *   node tools/video/film.mjs cut                  join shots and music.wav into parvaaz-demo.mp4
 *
 * CUT='{"height":720,"skip":2,"bitrate":1800000,"file":"small.mp4"}' makes a small copy to send.
 * If the cut stops with "stuck at frame", the Mac's encoder has stalled: add "encoder":"prefer-software" to CUT.
 * FILM=trailer does the same with trailer.js, trailer.json and trailer_music.py, FILM=showcase with the long demo and FILM=intro with the two-minute intro.
 *
 * FILM=war is the India v Pakistan film, FILM=victory the second one, where Pakistan wins. Join them with join.swift.
 *
 * Needs the dev server on port 5173 (or its address in GAME), Google Chrome, and `playwright-core` and `mp4-muxer` in NODE_LIBS.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.OUT ?? path.join(here, 'out');
const need = createRequire(path.join(process.env.NODE_LIBS ?? here, 'x.js'));
const { chromium } = need('playwright-core');
const FILM = process.env.FILM ?? 'demo'; // 'demo', 'trailer', 'showcase', 'intro', 'domains', 'war' or 'victory'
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
  const timeline = JSON.parse(fs.readFileSync(path.join(here, FILM === 'demo' ? 'timeline.json' : `${FILM}.json`)));
  await page.goto('http://127.0.0.1:5173/README-none.html').catch(() => {});
  await page.setContent('<html></html>');
  await page.addScriptTag({ path: path.join(process.env.NODE_LIBS ?? here, 'node_modules/mp4-muxer/build/mp4-muxer.js') });
  await page.addScriptTag({ path: path.join(here, 'cut.js') });
  await page.exposeFunction('readFile', (name) => fs.readFileSync(path.join(OUT, path.basename(name))).toString('base64'));
  console.log(await page.evaluate((t) => window.cutFilm(t), { ...timeline, file: `parvaaz-${FILM}.mp4`, ...JSON.parse(process.env.CUT ?? '{}') }));
} else {
  await page.goto(process.env.GAME ?? 'http://127.0.0.1:5173/');
  await page.waitForFunction(() => window.__sim?.ready, null, { timeout: 90000 });
  await page.addScriptTag({ path: path.join(here, 'shots.js') });
  await page.addScriptTag({ path: path.join(here, 'script.js') });
  // The long demo borrows some shots of the trailer, and the intro borrows from both.
  if (FILM === 'showcase' || FILM === 'intro' || FILM === 'domains') await page.addScriptTag({ path: path.join(here, 'trailer.js') });
  if (FILM === 'intro' || FILM === 'domains') await page.addScriptTag({ path: path.join(here, 'showcase.js') });
  if (FILM === 'victory') await page.addScriptTag({ path: path.join(here, 'war.js') });
  if (FILM !== 'demo') await page.addScriptTag({ path: path.join(here, `${FILM}.js`) });
  await page.click('#btn-resume', { timeout: 20000 });
  const all = await page.evaluate(() => window.filmList());
  let items = list.split(',');
  if (list === 'rest') {
    const cut = JSON.parse(fs.readFileSync(path.join(here, FILM === 'demo' ? 'timeline.json' : `${FILM}.json`)));
    const names = [...new Set((cut.shots ?? cut.clips ?? cut).map((c) => (typeof c === 'string' ? c : Array.isArray(c) ? c[0] : (c.shot ?? c.name))))];
    items = names.filter((n) => {
      const kept = path.join(OUT, `${n}.json`);
      return all[n] && !(fs.existsSync(kept) && JSON.parse(fs.readFileSync(kept)).script === all[n].script);
    });
    console.log(items.length, 'of', names.length, 'shots to film');
  }
  // Shots in the same place are filmed one after the other, because going somewhere else takes a while.
  const place = (item) => all[item.split('@')[0]]?.place ?? '';
  items.sort((a, b) => place(a).localeCompare(place(b)));
  for (const item of items) {
    const t0 = Date.now();
    // "navy@1.2" also saves the full picture at 1.2 seconds.
    const [name, ...stills] = item.split('@');
    const info = await Promise.race([
      page.evaluate(([n, m, st]) => window.filmShot(n, m, st), [name, mode, stills.map(Number)]),
      new Promise((r) => setTimeout(r, mode !== 'check' ? 600000 : 120000, null)),
    ]);
    if (!info) {
      console.log(name, 'got stuck');
      process.exit(1);
    }
    console.log(name, JSON.stringify(info), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
}
await browser.close();
// The time limits above would otherwise keep this running after the last shot.
process.exit(0);
