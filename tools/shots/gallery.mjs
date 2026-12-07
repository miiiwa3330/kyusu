// 産地・取っ手・手がかりごとの見た目と、名品の演出を撮る（開発サーバーを立ち上げてから）
//   node tools/shots/gallery.mjs [URL]
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const url = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5173/';
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out', 'gallery');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => {
  document.querySelector('#title').hidden = true;
  window.__kyusu.holdTitle();
});

// 条件に合う急須を探して台に乗せる
const showWhere = async (name, cond) => {
  const found = await page.evaluate((src) => {
    const { bench, kyusuAt } = window.__kyusu;
    const f = new Function('k', `return (${src})(k)`);
    for (let i = 0; i < 20000; i++) {
      const k = kyusuAt('gallery', i);
      if (f(k)) {
        bench.reset();
        bench.present(k, 10, 'slide');
        return `${k.kiln} ${k.look.form} ${k.grade} ${JSON.stringify(k.cues)}`;
      }
    }
    return null;
  }, cond.toString());
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(out, `${name}.png`), clip: { x: 0, y: 180, width: 390, height: 390 } });
  console.log(name, found);
};

for (const kiln of ['tokoname', 'banko', 'yixing', 'arita', 'bizen', 'kyo', 'kutani']) {
  await showWhere(`kiln-${kiln}`, new Function('k', `return k.kiln === '${kiln}' && k.grade !== 'defect'`));
}
// 型の一覧と名工の作は tools/shots/kinds.mjs で撮る
await showWhere('cue-crack', (k) => k.cues.crack);
await showWhere('cue-lid', (k) => k.cues.lidTilt !== 0);
await showWhere('cue-warp', (k) => k.cues.warp > 0);
await showWhere('cue-chip', (k) => k.cues.chip);
// 汚れは暗い土（明るい汚れ）と明るい地（暗い汚れ）の両方を見る
await showWhere('cue-stain-dark', (k) => k.cues.stain && !k.rush && k.kiln === 'tokoname');
await showWhere('cue-stain-light', (k) => k.cues.stain && !k.rush && k.kiln === 'arita');
// きらめきの 5 段階
for (const lv of [1, 2, 3, 4, 5]) {
  await showWhere(`sparkle-${lv}`, new Function('k', `return k.cues.sparkle === ${lv} && k.kiln === 'tokoname'`));
}
await showWhere('sparkle-meihin', (k) => k.grade === 'meihin' && k.cues.sparkle >= 3);
await page.evaluate(() => window.__kyusu.hud.banner('名品！<small>230,000円</small>', 'g5', 5000));
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(out, 'banner-gold.png') });
await browser.close();
