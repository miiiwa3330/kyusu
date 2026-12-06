// 結果を共有する画像（1080×1350）と、X に投稿する文
import { GRADE_BY_ID, GRADE_RANK, type GradeId } from '../core/rules';
import { highlightName, type RunState } from '../core/run';
import { yen } from '../lib/format';

const W = 1080;
const H = 1350;

export const HASHTAG = '急須鑑定';

/** 名品以上は、共有の文と画像で目立たせる */
const isRare = (g: GradeId | undefined) => !!g && GRADE_RANK[g] >= GRADE_RANK.meihin;

export function shareText(s: RunState): string {
  const lines = [`急須鑑定で${s.inspected}個を検品して、売上 ${yen(s.score)}円。最大${s.maxCombo}コンボ`];
  const b = s.bestShipped;
  if (b && isRare(b.grade)) lines.push(`${GRADE_BY_ID[b.grade].name}・${highlightName(b)}を出荷した`);
  const w = s.bestSmashed;
  if (w && isRare(w.grade)) lines.push(`${GRADE_BY_ID[w.grade].name}・${highlightName(w)}（${yen(w.value)}円）を割ってしまった…`);
  return lines.join('\n');
}

export function xIntentUrl(s: RunState, url: string): string {
  const p = new URLSearchParams({ text: shareText(s), url, hashtags: HASHTAG });
  return `https://x.com/intent/post?${p.toString()}`;
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

/** 結果の画像を作る。snapshot は 3D の場面（破片の山）の画像 */
export async function renderShareImage(s: RunState, snapshot: string | null, day: string): Promise<Blob> {
  await Promise.allSettled([
    document.fonts.load('400 80px "Zen Antique"'),
    document.fonts.load('900 80px "Zen Kaku Gothic New"'),
    document.fonts.load('700 40px "Zen Kaku Gothic New"'),
  ]);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#14100c';
  ctx.fillRect(0, 0, W, H);

  // 上：場面の絵（破片の山）
  const photoH = 760;
  if (snapshot) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, photoH);
    ctx.clip();
    try {
      const img = await loadImage(snapshot);
      const scale = Math.max(W / img.width, photoH / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (W - w) / 2, (photoH - h) / 2 - 40, w, h);
    } catch {
      /* 絵がなくても文字だけで作る */
    }
    ctx.restore();
  }
  const fade = ctx.createLinearGradient(0, photoH - 260, 0, photoH);
  fade.addColorStop(0, 'rgba(20,16,12,0)');
  fade.addColorStop(1, 'rgba(20,16,12,1)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, photoH - 260, W, 260);
  const top = ctx.createLinearGradient(0, 0, 0, 220);
  top.addColorStop(0, 'rgba(20,16,12,0.85)');
  top.addColorStop(1, 'rgba(20,16,12,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, 220);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f3ead8';
  ctx.font = '400 96px "Zen Antique", serif';
  ctx.fillText('急須鑑定', W / 2, 130);
  ctx.font = '700 30px "Zen Kaku Gothic New", sans-serif';
  ctx.fillStyle = '#a89c88';
  ctx.fillText(`${day} の検品`, W / 2, 180);

  // 売上
  ctx.fillStyle = '#a89c88';
  ctx.font = '700 34px "Zen Kaku Gothic New", sans-serif';
  ctx.fillText('売上', W / 2, photoH + 10);
  ctx.fillStyle = '#f3ead8';
  ctx.font = '900 150px "Zen Kaku Gothic New", sans-serif';
  const scoreText = yen(s.score);
  const sw = ctx.measureText(scoreText).width;
  ctx.fillText(scoreText, W / 2 - 30, photoH + 160);
  ctx.font = '700 54px "Zen Kaku Gothic New", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('円', W / 2 - 30 + sw / 2 + 10, photoH + 160);

  // 数字の行
  ctx.textAlign = 'center';
  const accuracy = s.inspected ? Math.round((s.correct / s.inspected) * 100) : 0;
  const cells: [string, string][] = [
    ['検品', `${s.inspected}個`],
    ['正解率', `${accuracy}%`],
    ['最大コンボ', `${s.maxCombo}`],
    ['割った', `${s.smashed}個`],
  ];
  const cy = photoH + 270;
  ctx.strokeStyle = 'rgba(255,240,220,0.15)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(80, cy - 70);
  ctx.lineTo(W - 80, cy - 70);
  ctx.moveTo(80, cy + 40);
  ctx.lineTo(W - 80, cy + 40);
  ctx.stroke();
  cells.forEach(([label, value], i) => {
    const x = 80 + ((W - 160) / cells.length) * (i + 0.5);
    ctx.fillStyle = '#a89c88';
    ctx.font = '700 26px "Zen Kaku Gothic New", sans-serif';
    ctx.fillText(label, x, cy - 30);
    ctx.fillStyle = '#f3ead8';
    ctx.font = '900 46px "Zen Kaku Gothic New", sans-serif';
    ctx.fillText(value, x, cy + 22);
  });

  // いちばんの出荷・もったいない
  let ly = cy + 110;
  ctx.font = '700 32px "Zen Kaku Gothic New", sans-serif';
  const b = s.bestShipped;
  if (b) {
    ctx.fillStyle = isRare(b.grade) ? '#e6b955' : '#f3ead8';
    ctx.fillText(`いちばんの出荷：${GRADE_BY_ID[b.grade].name}・${highlightName(b)} ${yen(b.value)}円`, W / 2, ly);
    ly += 52;
  }
  const w = s.bestSmashed;
  if (w && w.value >= 30_000) {
    ctx.fillStyle = '#ff9c82';
    ctx.fillText(`割ってしまった：${GRADE_BY_ID[w.grade].name}・${highlightName(w)} ${yen(w.value)}円`, W / 2, ly);
  }

  ctx.fillStyle = '#6d6455';
  ctx.font = '700 26px "Zen Kaku Gothic New", sans-serif';
  ctx.fillText(`#${HASHTAG}  ${location.host}`, W / 2, H - 40);

  return new Promise((resolve, reject) => c.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('画像を作れない'))), 'image/png'));
}
