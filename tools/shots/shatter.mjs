// 割れ方を確かめる：急須を奥の壁へ投げ、当たった直後・飛び散る途中・落ちたあとを撮る。割る処理の重さも出す。
// 開発サーバーを立ち上げてから：node tools/shots/shatter.mjs [URL]
// 画像は tools/shots/out/shatter-*.png（コミットしない）
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const url = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5173/';
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__kyusu, null, { timeout: 30000 });
await page.waitForTimeout(2500);
await page.waitForFunction(() => window.__kyusu, null, { timeout: 30000 });
await page.evaluate(() => {
  document.querySelector('#title').hidden = true;
  window.__kyusu.holdTitle();
});

// 産地と形ごとに 1 個ずつ割る
const cases = [
  { name: 'tokoname', test: (k) => k.kind === 'tk-maru' },
  { name: 'arita', test: (k) => k.kiln === 'arita' && k.look.pattern === 'sometsuke' },
  { name: 'yixing', test: (k) => k.kind === 'yx-sekihyo' },
  // 角・帯・截蓋・足のある形
  { name: 'shiho', test: (k) => k.kind === 'yx-shiho' },
  { name: 'chikusetsu', test: (k) => k.kind === 'yx-chikusetsu' },
  { name: 'bijin', test: (k) => k.kind === 'yx-bijin' },
  { name: 'kiku', test: (k) => k.kind === 'ky-kiku' },
  // 名工の作：蓮弁の冠・2 本の鉄の弦・筒の取っ手と円錐の蓋・布の結び目・半円の胴・竹の持ち手と桃のつまみ
  { name: 'm-sengmao', master: 'shidabin-sengmao' },
  { name: 'm-nyoi', master: 'seifu3-nyoi' },
  { name: 'm-fukubori', master: 'mokubei-fukubori' },
  { name: 'm-yinbao', master: 'shidabin-yinbao' },
  { name: 'm-banwa', master: 'mansheng-banwa' },
  { name: 'm-rengetsu', master: 'rengetsu-cha' },
];
for (const c of cases) {
  const perf = await page.evaluate(async ([src, master]) => {
    const { bench, stage, kyusuAt, sampleMaster } = window.__kyusu;
    let k;
    if (master) k = sampleMaster(master);
    else {
      const test = new Function('k', `return (${src})(k)`);
      for (let i = 0; i < 4000; i++) {
        k = kyusuAt('shatter', i);
        if (k.grade !== 'defect' && test(k)) break;
      }
    }
    bench.reset();
    stage.paused = false;
    stage.setViewShift(-60);
    bench.present(k, 10, 'slide');
    await new Promise((r) => setTimeout(r, 700));
    window.__kyusuPerf = {};
    const ms = bench.smash({ power: 1.2, fast: false, aim: { x: 0, y: 0 } });
    await new Promise((r) => setTimeout(r, ms + 40));
    stage.paused = true;
    return window.__kyusuPerf;
  }, [c.test?.toString() ?? '', c.master ?? null]);
  console.log(c.name, Object.entries(perf ?? {}).map(([k, v]) => `${k} ${v.sum.toFixed(1)}ms`).join(" / "));
  await page.screenshot({ path: path.join(out, `shatter-${c.name}-1hit.png`) });
  await page.evaluate(async () => {
    window.__kyusu.stage.paused = false;
    await new Promise((r) => setTimeout(r, 160));
    window.__kyusu.stage.paused = true;
  });
  await page.screenshot({ path: path.join(out, `shatter-${c.name}-2fly.png`) });
  await page.evaluate(async () => {
    window.__kyusu.stage.paused = false;
    await new Promise((r) => setTimeout(r, 2200));
  });
  await page.screenshot({ path: path.join(out, `shatter-${c.name}-3floor.png`) });
}
console.log(errors.length ? errors.join('\n') : 'ブラウザのエラーなし');
await browser.close();
