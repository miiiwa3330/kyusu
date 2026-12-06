// 蓋の穴を押さえる確かめ：1 本目の指で持って注ぎ、2 本目の指で穴を押さえたときを撮る（開発サーバーを立ち上げてから）
//   node tools/shots/hole.mjs [URL]
// 2 本指のタッチは Chrome DevTools Protocol で送る。画像は tools/shots/out/hole/
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const url = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5173/';
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out', 'hole');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__kyusu, null, { timeout: 30000 });
await page.waitForTimeout(2500);
await page.waitForFunction(() => window.__kyusu, null, { timeout: 30000 });
await page.evaluate(() => {
  document.querySelector('#title').hidden = true;
  window.__kyusu.holdTitle();
  window.__kyusu.stage.setViewShift(-60);
});
const cdp = await context.newCDPSession(page);
const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
const wait = (ms) => page.waitForTimeout(ms);
const clip = { x: 0, y: 200, width: 390, height: 520 };

const run = async (name, cond) => {
  const found = await page.evaluate((src) => {
    const { bench, kyusuAt } = window.__kyusu;
    const f = new Function('k', `return (${src})(k)`);
    for (let i = 0; i < 40000; i++) {
      const k = kyusuAt('hole', i);
      if (f(k)) {
        bench.reset();
        bench.present(k, 10, 'slide');
        return `${k.kiln} ${k.grade} defect=${k.defect} leak=${k.cues.leak.toFixed(2)} lidTilt=${k.cues.lidTilt.toFixed(1)}`;
      }
    }
    return null;
  }, cond.toString());
  await wait(500);
  const x0 = 195;
  const y0 = 520;
  await touch('touchStart', [[x0, y0]]);
  for (let i = 1; i <= 12; i++) {
    await touch('touchMove', [[x0 + i * 9, y0 - i * 3]]);
    await wait(16);
  }
  const f1 = [x0 + 108, y0 - 36];
  await wait(700);
  await page.screenshot({ path: path.join(out, `${name}-a-pour.png`), clip });
  // 2 本目の指で穴を押さえる
  await touch('touchStart', [f1, [90, 300]]);
  await wait(250);
  await page.screenshot({ path: path.join(out, `${name}-b-press.png`), clip });
  await wait(700);
  await page.screenshot({ path: path.join(out, `${name}-c-held.png`), clip });
  const state = await page.evaluate(() => ({ pressed: window.__kyusu.bench.holePressed }));
  // 2 本目を離す → また出る
  await touch('touchEnd', [f1]);
  await wait(400);
  await page.screenshot({ path: path.join(out, `${name}-d-release.png`), clip });
  await touch('touchEnd', []);
  await wait(500);
  console.log(name, found, state);
};

await run('good', (k) => k.grade === 'ryo' && k.cues.leak === 0 && k.cues.stream === 0 && k.cues.drip === 0 && k.kiln === 'tokoname');
await run('futa', (k) => k.defect === 'futa' && k.cues.leak > 0.85 && k.cues.lidTilt === 0);
await run('good-slow', (k) => k.grade !== 'defect' && k.cues.leak > 0.15 && k.cues.stream === 0);
console.log(errors.length ? errors.join('\n') : 'ブラウザのエラーなし');
await browser.close();
