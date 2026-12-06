// 重さを測る：古いスマホのつもりで CPU を遅くし（既定 4 倍）、自動で割る・出荷を続けて 25 秒遊び、
// フレームの時間・描画の細かさの変化・割る処理と形を作る処理の時間を出す。
// 開発サーバーを立ち上げてから：node tools/shots/perf.mjs [URL] [--cpu=4]
// 本当のスマホの GPU の遅さまでは再現できない（目安）。結果は docs/tech/stack.md「重さ」に残す
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const url = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5173/';
const cpu = Number(args.find((a) => a.startsWith('--cpu='))?.slice(6) ?? 4);
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true });
const logs = [];
page.on('console', (m) => logs.push(m.text()));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(`${url}?seed=perf1`, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__kyusu, null, { timeout: 30000 });
await page.waitForTimeout(2500);
await page.waitForFunction(() => window.__kyusu, null, { timeout: 30000 });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });

await page.click('#btn-start');
await page.waitForTimeout(4200);
// フレームの時間を集める
await page.evaluate(() => {
  window.__frames = [];
  window.__kyusuPerf = {};
  let last = performance.now();
  const loop = (t) => {
    window.__frames.push(t - last);
    last = t;
    if (!window.__stopFrames) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
});
const flick = async (down) => {
  await page.mouse.move(195, down ? 380 : 470);
  await page.mouse.down();
  await page.mouse.move(195, down ? 560 : 300, { steps: 4 });
  await page.mouse.up();
};
const t0 = Date.now();
let n = 0;
while (Date.now() - t0 < 25_000) {
  await flick(n % 3 === 2);
  n++;
  await page.waitForTimeout(450);
}
const res = await page.evaluate(() => {
  window.__stopFrames = true;
  const f = window.__frames.slice(5).sort((a, b) => a - b);
  const avg = f.reduce((a, b) => a + b, 0) / f.length;
  const pick = (p) => f[Math.floor(f.length * p)];
  return {
    frames: f.length,
    fps: Math.round(1000 / avg),
    p50: pick(0.5).toFixed(1),
    p95: pick(0.95).toFixed(1),
    p99: pick(0.99).toFixed(1),
    over50ms: f.filter((x) => x > 50).length,
    quality: window.__kyusu.stage.quality,
    perf: Object.fromEntries(Object.entries(window.__kyusuPerf).map(([k, v]) => [k, `平均 ${(v.sum / v.count).toFixed(1)}ms・最大 ${v.max.toFixed(1)}ms（${v.count} 回）`])),
  };
});
console.log(`CPU ${cpu} 倍遅く・${n} 回判定`);
console.log(JSON.stringify(res, null, 1));
const q = logs.filter((l) => l.includes('描画の細かさ') || l.includes('pageerror'));
if (q.length) console.log(q.join('\n'));
await browser.close();
