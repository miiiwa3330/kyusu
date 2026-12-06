// OGP 画像（public/og.png、1200×630）とホーム画面のアイコン（public/apple-touch-icon.png）を作る。
// 開発サーバーを立ち上げてから：node tools/og.mjs [URL]
// 割れる瞬間の 3D の絵を撮り、題字と並べる。素材はすべてこのリポジトリの中で作ったもの
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const url = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5173/';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});

// 1) 割れる瞬間を撮る
const game = await browser.newPage({ viewport: { width: 560, height: 630 }, deviceScaleFactor: 2 });
await game.goto(url, { waitUntil: 'load' });
await game.waitForFunction(() => window.__kyusu, null, { timeout: 30000 });
await game.waitForTimeout(2500);
await game.waitForFunction(() => window.__kyusu, null, { timeout: 30000 });
await game.evaluate(() => {
  document.querySelector('#title').hidden = true;
  document.querySelector('#mute').hidden = true;
  window.__kyusu.holdTitle();
});
const shot = await game.evaluate(async () => {
  const { bench, stage, kyusuAt } = window.__kyusu;
  let k;
  for (let i = 0; i < 5000; i++) {
    k = kyusuAt('og', i);
    if (k.kiln === 'tokoname' && k.clayName === '朱泥' && k.look.shape === 'maru' && k.look.handle === 'side' && k.grade === 'ryo' && !k.cues.spots) break;
  }
  bench.reset();
  stage.setViewShift(-20);
  bench.present(k, 10, 'slide');
  await new Promise((r) => setTimeout(r, 900));
  // 奥の壁へ投げつけて、当たった直後を撮る
  const ms = bench.smash({ power: 1.3, fast: false, aim: { x: -0.2, y: 0.2 } });
  await new Promise((r) => setTimeout(r, ms + 75));
  stage.paused = true;
  return stage.snapshot('image/png');
});
await game.close();

// 2) 題字と並べる
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(`<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Zen+Antique&family=Zen+Kaku+Gothic+New:wght@700;900&display=block" rel="stylesheet">
<style>
  body { margin: 0; width: 1200px; height: 630px; background: #14100c; color: #f3ead8; display: flex; overflow: hidden; font-family: 'Zen Kaku Gothic New'; }
  .pic { width: 600px; height: 630px; background: url(${shot}) center / cover; -webkit-mask-image: linear-gradient(90deg, #000 70%, transparent); }
  .txt { flex: 1; display: flex; flex-direction: column; justify-content: center; padding-left: 40px; margin-left: -70px; }
  .k { font-size: 26px; letter-spacing: .3em; color: #a89c88; font-weight: 700; }
  h1 { font-family: 'Zen Antique'; font-weight: 400; font-size: 128px; margin: 6px 0 0; letter-spacing: .04em; line-height: 1.1; }
  .t { font-family: 'Zen Antique'; font-size: 44px; color: #efe3c8; margin-top: 4px; }
  .d { font-size: 26px; color: #a89c88; font-weight: 700; margin-top: 30px; line-height: 1.6; }
  .tags { display: flex; gap: 12px; margin-top: 26px; }
  .d { font-size: 24px; }
  .tags b { font-family: 'Zen Antique'; font-weight: 400; font-size: 30px; padding: 4px 18px; border-radius: 10px; }
</style></head><body>
<div class="pic"></div>
<div class="txt">
  <div class="k">窯元の検品場</div>
  <h1>急須鑑定</h1>
  <div class="t">割るか、出すか。</div>
  <div class="d">次々に来る急須を叩いて、注いで鑑定し、<br>不良品は壁へ投げて割る。60秒の検品ゲーム。</div>
  <div class="tags"><b style="background:#d0402a">割る</b><b style="background:#2f5487">出荷</b><b style="background:#efe3c8;color:#2b2018">叩く</b><b style="box-shadow:inset 0 0 0 2px #a9d4f0;color:#a9d4f0">注ぐ</b></div>
</div>
</body></html>`);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(root, 'public', 'og.png') });
console.log('public/og.png');

// 3) ホーム画面のアイコン（icon.svg を 180px に）
const svg = await readFile(path.join(root, 'public', 'icon.svg'), 'utf8');
const icon = await browser.newPage({ viewport: { width: 180, height: 180 } });
await icon.setContent(`<html><body style="margin:0;background:#14100c">${svg.replace('<svg ', '<svg width="180" height="180" ')}</body></html>`);
await icon.screenshot({ path: path.join(root, 'public', 'apple-touch-icon.png') });
console.log('public/apple-touch-icon.png');
await browser.close();
