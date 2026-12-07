// 注ぐ様子を、手がかりの種類ごとに撮る（開発サーバーを立ち上げてから）
//   node tools/shots/pour.mjs [URL]
// 指（マウス）で急須を持って右へ傾け、注いでいる途中と、離したあとの雫を撮る。画像は tools/shots/out/pour/
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const url = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5173/';
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out', 'pour');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__kyusu, null, { timeout: 30000 });
// 開発サーバーが初回に読み込み直すことがあるので、落ち着くまで待つ
await page.waitForTimeout(2500);
await page.waitForFunction(() => window.__kyusu, null, { timeout: 30000 });
await page.evaluate(() => {
  document.querySelector('#title').hidden = true;
  window.__kyusu.holdTitle();
  // 遊んでいる間と同じ見え方にする
  window.__kyusu.stage.setViewShift(-60);
});

const clip = { x: 0, y: 110, width: 390, height: 560 };
const pour = async (name, cond) => {
  const found = await page.evaluate((src) => {
    const { bench, kyusuAt } = window.__kyusu;
    const f = new Function('k', `return (${src})(k)`);
    for (let i = 0; i < 40000; i++) {
      const k = kyusuAt('pour', i);
      if (f(k)) {
        bench.reset();
        bench.present(k, 10, 'slide');
        const c = k.cues;
        return `${k.kiln} ${k.look.form} ${k.grade} defect=${k.defect} drip=${c.drip.toFixed(2)} stream=${c.stream.toFixed(2)} ${c.streamKind} flow=${c.flow}`;
      }
    }
    return null;
  }, cond.toString());
  await page.waitForTimeout(500);
  const x0 = 195;
  const y0 = 380;
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(x0 + i * 9, y0 - i * 2);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(650);
  await page.screenshot({ path: path.join(out, `${name}-a-pour.png`), clip });
  // 少しずつ戻して止める
  for (let i = 12; i >= 4; i--) {
    await page.mouse.move(x0 + i * 9, y0 - i * 2);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, `${name}-b-stop.png`), clip });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, `${name}-c-after.png`), clip });
  await page.mouse.up();
  await page.waitForTimeout(400);
  console.log(name, found);
};

await pour('good', (k) => k.grade === 'ryo' && k.kind === 'tk-maru' && k.cues.drip === 0 && k.cues.stream === 0 && k.cues.flow === 0);
// 水の筋の 5 段階
for (const lv of [1, 2, 3, 4, 5]) {
  await pour(`flow-${lv}`, new Function('k', `return k.cues.flow === ${lv} && k.kiln === 'banko' && k.cues.drip === 0`));
}
await pour('mizukire', (k) => k.defect === 'mizukire' && k.cues.drip > 0.8 && k.kiln === 'tokoname');
await pour('dashi-split', (k) => k.defect === 'dashi' && k.cues.streamKind === 'split' && k.cues.stream > 0.8);
await pour('dashi-twist', (k) => k.defect === 'dashi' && k.cues.streamKind === 'twist' && k.cues.stream > 0.8);
await pour('dashi-sputter', (k) => k.defect === 'dashi' && k.cues.streamKind === 'sputter' && k.cues.stream > 0.8);
await pour('top-handle', (k) => ['ar-maru', 'bk-dobin', 'ky-dobin', 'ar-hakkaku'].includes(k.kind) && k.grade !== 'defect');
// 名工の作：背の高い胴と円錐の蓋・金属の弦・口の高い注ぎ口と冠
await pour('m-seiji', (k) => k.master === 'mokubei-seiji');
await pour('m-nyoi', (k) => k.master === 'seifu3-nyoi');
await pour('m-sengmao', (k) => k.master === 'shidabin-sengmao');
console.log(errors.length ? errors.join('\n') : 'ブラウザのエラーなし');
await browser.close();
