// 当たりの演出を確かめる：等級ごとに、最初の急須がその等級になる種で遊び、下へ払って出荷して途中を撮る。
// 開発サーバーを立ち上げてから：node tools/shots/reveal.mjs [URL]
// ?seed= は開発のときだけ効く（本番のビルドには入らない）。種は src/core/kyusu.ts の生成で探したもの
// 画像は tools/shots/out/reveal-*.png（コミットしない）
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5173/';
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});

// 等級 → 最初の急須がその等級になる種と、撮る時刻（出荷してからの ms）
const cases = [
  { grade: 'ippin', seed: 'demo20', at: [200, 500] },
  { grade: 'meihin', seed: 'demo276', at: [300, 700] },
  { grade: 'zeppin', seed: 'demo710', at: [400, 1300, 2400] },
  { grade: 'kokuho', seed: 'demo1975', at: [400, 1500, 2000, 3200] },
  { grade: 'maboroshi', seed: 'demo27122', at: [600, 2000, 2700, 3800, 5600] },
];
const errors = [];
for (const c of cases) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
  page.on('pageerror', (e) => errors.push(`${c.grade}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${c.grade}: ${m.text()}`));
  await page.goto(`${base}?seed=${c.seed}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__kyusu, null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  await page.waitForFunction(() => window.__kyusu, null, { timeout: 30000 });
  await page.click('#btn-start');
  await page.waitForTimeout(4200);
  // 下へ払って出荷
  await page.mouse.move(195, 380);
  await page.mouse.down();
  await page.mouse.move(195, 560, { steps: 5 });
  await page.mouse.up();
  const t0 = Date.now();
  for (const ms of c.at) {
    const wait = ms - (Date.now() - t0);
    if (wait > 0) await page.waitForTimeout(wait);
    await page.screenshot({ path: path.join(out, `reveal-${c.grade}-${ms}.png`) });
  }
  const time = await page.evaluate(() => document.querySelector('#time').textContent);
  console.log(c.grade, '撮った。残り', time, '秒');
  await page.close();
}
console.log(errors.length ? errors.join('\n') : 'ブラウザのエラーなし');
await browser.close();
