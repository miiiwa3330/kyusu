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
        return `${k.kiln} ${k.look.shape} ${k.look.handle} ${k.grade} ${JSON.stringify(k.cues)}`;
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
for (const shape of ['sekihyo', 'seishi', 'tekkyu', 'hohin']) {
  await showWhere(`shape-${shape}`, new Function('k', `return k.look.shape === '${shape}' && k.grade !== 'defect'`));
}
// 実在の名工の作（絶品以上。出る数が少ないので広く探す）
await page.evaluate(() => {
  window.__findMaster = (id) => {
    const { kyusuAt } = window.__kyusu;
    for (let s = 0; s < 3000000; s++) {
      const k = kyusuAt(`m${s}`, 0);
      if (k.master === id) return k;
    }
    return null;
  };
});
for (const id of ['shi-dabin', 'gu-jingzhou', 'chen-mingyuan', 'shao-daheng', 'aoki-mokubei', 'jozan-3', 'jozan-1', 'hui-mengchen', 'mori-yusetsu']) {
  const label = await page.evaluate((mid) => {
    const k = window.__findMaster(mid);
    if (!k) return null;
    window.__kyusu.bench.reset();
    window.__kyusu.bench.present(k, 10, 'slide');
    return `${k.grade} ${k.kiln} ${k.look.shape} ${k.look.handle}`;
  }, id);
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(out, `master-${id}.png`), clip: { x: 0, y: 180, width: 390, height: 390 } });
  console.log('master', id, label);
}
await showWhere('handle-top', (k) => k.look.handle === 'top');
await showWhere('handle-back', (k) => k.look.handle === 'back');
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
await page.evaluate(() => window.__kyusu.hud.banner('名品！<small>銘「月影」 230,000円</small>', 'g5', 5000));
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(out, 'banner-gold.png') });
await browser.close();
