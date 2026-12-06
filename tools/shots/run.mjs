// スマホ幅（390×844）で画面を撮って確かめる道具。手元の Chrome を使う（playwright-core）。
// 使い方：npm run dev を立ち上げてから
//   node tools/shots/run.mjs [URL] [--full]
//   --full：60 秒を最後まで遊び、結果・ランキング・共有の画面まで撮る
// 画像は tools/shots/out/（コミットしない）。ブラウザのエラーも一覧で出す
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const args = process.argv.slice(2);
const url = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5173/';
const full = args.includes('--full');
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out');
await mkdir(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  // GPU を使う（ソフトウェア描画だと 10fps 前後になり、CSS のアニメーションも進まず確かめられない）
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));

const shot = async (name) => {
  await page.screenshot({ path: path.join(out, `${name}.png`) });
  console.log('shot', name);
};
const wait = (ms) => page.waitForTimeout(ms);
// 割る：急須を持って、上（奥）へ払って離す
// 出荷：急須を下（手前）へ払って離す
const flickDown = async () => {
  await page.mouse.move(195, 380);
  await page.mouse.down();
  await page.mouse.move(195, 560, { steps: 5 });
  await page.mouse.up();
};
const flick = async (dx = 0) => {
  await page.mouse.move(195, 470);
  await page.mouse.down();
  await page.mouse.move(195 + dx, 300, { steps: 5 });
  await page.mouse.up();
};

await page.goto(url, { waitUntil: 'networkidle' });
await wait(1500);
await shot('01-title');

await page.click('#btn-start');
await wait(2600);
await shot('02-countdown');
await wait(1600);
await shot('03-playing');
// 遊び始めの指の案内：後半（下へ払って出荷）
await wait(1500);
await shot('03b-coach');

// 割る：投げて壁に当たる前後と、破片が落ちるところ。撮る間は 3D の時間を止める（撮影に 100ms ほどかかるため）
const frozen = async (name, afterMs) => {
  await wait(afterMs);
  await page.evaluate(() => (window.__kyusu.stage.paused = true));
  await shot(name);
  await page.evaluate(() => (window.__kyusu.stage.paused = false));
};
await flick();
await frozen('04-smash-throw', 60);
await frozen('05-smash-hit', 120);
await frozen('06-smash-fly', 250);
await wait(500);

// 叩く
await page.mouse.click(195, 420);
await wait(150);
await shot('07-tap');

// 出荷
await flickDown();
await wait(90);
await shot('08-ship');

// しばらく交互に判定して、山と札を見る
for (let i = 0; i < 14; i++) {
  if (i % 3 === 0) await flickDown();
  else await flick(((i % 5) - 2) * 40);
  await wait(260);
}
await wait(1200);
await shot('09-pile');
// しばらく何もしないと、指の案内がまた出る
await wait(6200);
await shot('09b-idle-coach');

if (full) {
  // 残りの時間も割り続ける
  const until = Date.now() + 62_000;
  while (Date.now() < until) {
    const playing = await page.evaluate(() => !document.querySelector('#controls')?.hasAttribute('hidden'));
    if (!playing) break;
    await flick(((Date.now() >> 8) % 5 - 2) * 40);
    await wait(200);
  }
  await wait(3500);
  await shot('10-result');
  await page.click('#btn-share');
  await wait(2500);
  await shot('11-share');
  await page.click('#share [data-close]');
  await page.click('#btn-result-ranking');
  await wait(1500);
  await shot('12-ranking');
}

console.log(errors.length ? `\nブラウザのエラー・警告 ${errors.length} 件:\n${[...new Set(errors)].join('\n')}` : '\nブラウザのエラー・警告なし');
await browser.close();
