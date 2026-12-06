// 急須の胴の模様（Canvas に描いて three.js のテクスチャにする）。
// 横 = 胴を一周（u）、縦 = 胴の高さ（v。上が口）。下の 16px は無地（注ぎ口・取っ手・蓋が使う）
import * as THREE from 'three';
import { createRng, type Rng } from '../core/rng';
import type { Kyusu } from '../core/kyusu';

export const TEX_W = 512;
export const TEX_H = 256;
/** 胴に使う縦の範囲（v=0 の行の位置）。その下は無地の帯 */
export const BODY_V0 = 16 / TEX_H;
/** 無地の帯を指す uv（注ぎ口などが使う） */
export const PLAIN_UV: [number, number] = [0.5, 8 / TEX_H];

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

const mix = (a: number, b: number, t: number): number => {
  const ch = (s: number) => Math.round(((a >> s) & 0xff) * (1 - t) + ((b >> s) & 0xff) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** 割れた断面・内側の土の色（釉の下の素地） */
export function clayColor(k: Kyusu): number {
  if (k.kiln === 'arita') return 0xe8e4da;
  return mix(k.look.color, 0xd9c3a0, 0.35);
}

/** v（0 = 底, 1 = 口）→ canvas の y */
const vy = (v: number) => (1 - v) * (TEX_H - 16);

function grain(ctx: CanvasRenderingContext2D, rng: Rng, strength: number) {
  const img = ctx.getImageData(0, 0, TEX_W, TEX_H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rng.next() - 0.5) * strength;
    d[i] = Math.max(0, Math.min(255, d[i]! + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1]! + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2]! + n));
  }
  ctx.putImageData(img, 0, 0);
}

/** 周を跨いでも途切れないように、左右に写して描く */
function wrapDraw(draw: (dx: number) => void) {
  draw(0);
  draw(-TEX_W);
  draw(TEX_W);
}

function sometsuke(ctx: CanvasRenderingContext2D, rng: Rng) {
  const blue = 'rgba(35, 62, 140, 0.88)';
  const pale = 'rgba(60, 95, 170, 0.35)';
  ctx.strokeStyle = blue;
  ctx.lineCap = 'round';
  // 上下の帯
  ctx.lineWidth = 3;
  for (const v of [0.9, 0.86, 0.12]) {
    ctx.beginPath();
    ctx.moveTo(0, vy(v));
    ctx.lineTo(TEX_W, vy(v));
    ctx.stroke();
  }
  // 唐草のうず
  const n = rng.int(4, 6);
  for (let i = 0; i < n; i++) {
    const cx = (i + rng.range(0.2, 0.8)) * (TEX_W / n);
    const cy = vy(rng.range(0.38, 0.62));
    wrapDraw((dx) => {
      ctx.fillStyle = pale;
      ctx.beginPath();
      ctx.ellipse(cx + dx, cy, 30, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 5; a += 0.2) {
        const r = 2 + a * 2.6;
        const x = cx + dx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r * 1.1;
        if (a === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      // 葉
      for (let j = 0; j < 4; j++) {
        const a = (j / 4) * Math.PI * 2 + rng.range(0, 1);
        ctx.fillStyle = blue;
        ctx.beginPath();
        ctx.ellipse(cx + dx + Math.cos(a) * 44, cy + Math.sin(a) * 40, 9, 4, a, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }
}

function goma(ctx: CanvasRenderingContext2D, rng: Rng) {
  // 窯の灰が溶けた胡麻。肩（上の方）に多い
  for (let i = 0; i < 900; i++) {
    const v = 1 - Math.pow(rng.next(), 2.2) * 0.75;
    const x = rng.range(0, TEX_W);
    const y = vy(v) + rng.range(-3, 3);
    const r = rng.range(0.6, 2.6);
    ctx.fillStyle = `rgba(${rng.int(170, 205)}, ${rng.int(150, 180)}, ${rng.int(70, 100)}, ${rng.range(0.4, 0.85)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function hidasuki(ctx: CanvasRenderingContext2D, rng: Rng) {
  // 藁が巻いてあった跡の赤い筋
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const x0 = rng.range(0, TEX_W);
    wrapDraw((dx) => {
      ctx.strokeStyle = `rgba(170, 52, 30, ${rng.range(0.35, 0.6)})`;
      ctx.lineWidth = rng.range(5, 11);
      ctx.beginPath();
      ctx.moveTo(x0 + dx, vy(0.05));
      ctx.bezierCurveTo(x0 + dx + rng.range(-60, 60), vy(0.4), x0 + dx + rng.range(-60, 60), vy(0.7), x0 + dx + rng.range(-80, 80), vy(1));
      ctx.stroke();
    });
  }
}

function kanna(ctx: CanvasRenderingContext2D, rng: Rng, base: number) {
  // 飛びカンナ：帯の中の小さな削り跡
  ctx.fillStyle = hex(mix(base, 0x000000, 0.3));
  for (const vc of [0.66, 0.32]) {
    for (let x = 0; x < TEX_W; x += 6) {
      ctx.globalAlpha = rng.range(0.4, 0.8);
      ctx.fillRect(x + rng.range(-1, 1), vy(vc) + rng.range(-8, 8), 2, rng.range(3, 6));
    }
  }
  ctx.globalAlpha = 1;
}

function tsuru(ctx: CanvasRenderingContext2D, rng: Rng) {
  // 白い鶴の線描き（萬古の上絵風）
  ctx.strokeStyle = 'rgba(240, 232, 214, 0.85)';
  ctx.fillStyle = 'rgba(240, 232, 214, 0.85)';
  ctx.lineCap = 'round';
  const cx = rng.range(0, TEX_W);
  const cy = vy(0.55);
  wrapDraw((dx) => {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + dx - 46, cy + 6);
    ctx.quadraticCurveTo(cx + dx - 10, cy - 34, cx + dx + 4, cy);
    ctx.quadraticCurveTo(cx + dx + 20, cy - 34, cx + dx + 56, cy + 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx + dx + 4, cy + 4, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(200, 40, 30, 0.9)';
    ctx.beginPath();
    ctx.arc(cx + dx + 12, cy - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(240, 232, 214, 0.85)';
  });
}

function spots(ctx: CanvasRenderingContext2D, rng: Rng) {
  // 窯変：焼きむらの黒っぽいしみ（不良ではない）
  const n = rng.int(2, 4);
  for (let i = 0; i < n; i++) {
    const x = rng.range(0, TEX_W);
    const y = vy(rng.range(0.2, 0.85));
    const r = rng.range(14, 34);
    wrapDraw((dx) => {
      const g = ctx.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      g.addColorStop(0, 'rgba(20, 12, 8, 0.45)');
      g.addColorStop(1, 'rgba(20, 12, 8, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x + dx - r, y - r, r * 2, r * 2);
    });
  }
}

/** ひび：細い折れ線と枝。胴の一か所にだけ入る（回して見ないと見えないことがある） */
function crack(ctx: CanvasRenderingContext2D, rng: Rng) {
  const x0 = rng.range(0, TEX_W);
  const v0 = rng.range(0.35, 0.8);
  const walk = (x: number, y: number, len: number, dir: number, width: number) => {
    const pts: [number, number][] = [[x, y]];
    for (let i = 0; i < len; i++) {
      dir += rng.range(-0.7, 0.7);
      x += Math.sin(dir) * rng.range(5, 10);
      y += Math.cos(dir) * rng.range(6, 11);
      pts.push([x, y]);
    }
    wrapDraw((dx) => {
      // 光の当たる縁と、暗い割れ目
      ctx.lineWidth = width + 1.6;
      ctx.strokeStyle = 'rgba(255, 245, 230, 0.25)';
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i ? ctx.lineTo(px + dx + 1, py + 1) : ctx.moveTo(px + dx + 1, py + 1)));
      ctx.stroke();
      ctx.lineWidth = width;
      ctx.strokeStyle = 'rgba(12, 6, 4, 0.95)';
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i ? ctx.lineTo(px + dx, py) : ctx.moveTo(px + dx, py)));
      ctx.stroke();
    });
    return pts;
  };
  const main = walk(x0, vy(v0), rng.int(9, 13), rng.range(-0.4, 0.4), 2.2);
  for (let b = 0; b < 2; b++) {
    const [bx, by] = main[rng.int(2, main.length - 2)]!;
    walk(bx, by, rng.int(3, 5), rng.range(-1.6, 1.6), 1.3);
  }
}

function bSticker(ctx: CanvasRenderingContext2D) {
  // 割り放題の B品の札（2 か所に貼る）
  for (const cx of [TEX_W * 0.25, TEX_W * 0.75]) {
    const cy = vy(0.5);
    ctx.fillStyle = '#c8321f';
    ctx.fillRect(cx - 34, cy - 30, 68, 60);
    ctx.strokeStyle = '#f6e7c8';
    ctx.lineWidth = 3;
    ctx.strokeRect(cx - 28, cy - 24, 56, 48);
    ctx.fillStyle = '#f6e7c8';
    ctx.font = '900 30px "Zen Kaku Gothic New", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('B品', cx, cy + 2);
  }
}

export function paintKyusuTexture(k: Kyusu): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(k.look.detailSeed);
  const base = k.look.color;

  // 下地：上下で少し明暗をつける
  const g = ctx.createLinearGradient(0, 0, 0, TEX_H);
  g.addColorStop(0, hex(mix(base, 0xffffff, 0.06)));
  g.addColorStop(0.85, hex(base));
  g.addColorStop(1, hex(base));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  const p = k.look.pattern;
  if (p === 'sometsuke') sometsuke(ctx, rng);
  if (p === 'goma') goma(ctx, rng);
  if (p === 'hidasuki') hidasuki(ctx, rng);
  if (p === 'kanna') kanna(ctx, rng, base);
  if (p === 'tsuru') tsuru(ctx, rng);
  if (k.cues.spots) spots(ctx, rng);
  if (k.cues.crack) crack(ctx, rng);
  if (k.rush) bSticker(ctx);

  grain(ctx, rng, k.kiln === 'arita' ? 6 : 16);

  // 無地の帯（下の 16px）
  ctx.fillStyle = hex(base);
  ctx.fillRect(0, TEX_H - 16, TEX_W, 16);
  return canvas;
}

export function makeKyusuTexture(k: Kyusu): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(paintKyusuTexture(k));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}
