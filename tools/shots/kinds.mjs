// ふつうの急須の型（50 種）と名工の作を 1 つずつ台に乗せて撮り、一覧の 1 枚にまとめる（開発サーバーを立ち上げてから）
//   node tools/shots/kinds.mjs [URL] [--only=id,id]
// 画像は tools/shots/out/kinds/（型ごとの画像と、一覧の sheet.png）
import { chromium } from 'playwright-core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const url = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5173/';
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out', 'kinds');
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

const ids = await page.evaluate(() => window.__kyusu.kindIds());
const masters = await page.evaluate(() => window.__kyusu.masterIds());
const shots = [];
for (const id of [...ids, ...masters.map((m) => `m:${m}`)]) {
  if (only && !only.includes(id.replace(/^m:/, ''))) continue;
  const label = await page.evaluate((key) => {
    const { bench, sampleKind, sampleMaster } = window.__kyusu;
    const k = key.startsWith('m:') ? sampleMaster(key.slice(2)) : sampleKind(key);
    bench.reset();
    bench.present(k, 10, 'slide');
    return window.__kyusu.label(k);
  }, id);
  await page.waitForTimeout(650);
  // 注ぎ口が右、少し斜めから
  await page.evaluate(() => window.__kyusu.faceSpout(-0.45));
  await page.waitForTimeout(60);
  const file = path.join(out, `${id.replace(':', '-')}.png`);
  await page.screenshot({ path: file, clip: { x: 20, y: 250, width: 350, height: 300 } });
  shots.push({ id, label, file });
  console.log(id, label);
}

// 一覧の 1 枚（5 列）
const cols = 5;
const cells = await Promise.all(
  shots.map(async (s) => `<figure><img src="data:image/png;base64,${(await readFile(s.file)).toString('base64')}"><figcaption>${s.id}<br>${s.label}</figcaption></figure>`),
);
const html = `<html><body style="margin:0;background:#222;color:#eee;font:11px sans-serif">
<div style="display:grid;grid-template-columns:repeat(${cols},175px);gap:2px">${cells.join('')}</div>
<style>figure{margin:0}img{width:175px;height:150px;object-fit:cover;display:block}figcaption{padding:2px 4px;height:28px;overflow:hidden}</style></body></html>`;
const sheetHtml = path.join(out, 'sheet.html');
await writeFile(sheetHtml, html);
const sheet = await browser.newPage({ viewport: { width: cols * 177, height: 400 }, deviceScaleFactor: 1 });
await sheet.goto(`file://${sheetHtml}`);
await sheet.screenshot({ path: path.join(out, 'sheet.png'), fullPage: true });
await browser.close();
console.log('sheet', path.join(out, 'sheet.png'));
