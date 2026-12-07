// 名工の作の絵付け・刻銘・浮彫を、胴の模様の Canvas に描く。
// 所蔵先の写真を見て、図柄の種類・色・置き場所だけを写した（写真そのものは使わない。出どころは docs/tech/credits.md）。
// 文字は読める字ではなく、筆の跡の形だけを描く（本物の銘文を写していないため）
import { createRng, type Rng } from '../core/rng';

/** 胴の周の位置 u（0〜1）。0 = 注ぎ口の向き、0.25 = 注ぎ口を右に見た正面、0.5 = 注ぎ口の反対、0.75 = 横手の側 */
type Us = readonly number[];

export type Paint =
  /** 刻んだ文字の列（銘）。cols 列、v0〜v1 の高さ。incised = 刻み（影と光）、なければ筆で描いた字 */
  | { kind: 'script'; u: Us; cols?: number; v?: [number, number]; color: string; incised?: boolean; size?: number }
  /** 山水：重なる山と木・家。fill = 面を塗る（染付の濃み） */
  | { kind: 'landscape'; u: Us; color: string; v?: [number, number]; w?: number; fill?: string }
  /** 木の肌（松・梅の切り株） */
  | { kind: 'bark'; color: string }
  /** 梅の枝と花 */
  | { kind: 'plum'; u: Us; color: string; flower: string }
  /** 金・白の細かな砂粒（鋪砂） */
  | { kind: 'speckle'; color: string; n: number }
  /** 胴を斜めに巻く波の筋（浮彫） */
  | { kind: 'swirl'; color: string; n: number; light?: string }
  /** 龍（浮彫） */
  | { kind: 'dragon'; u: Us; color: string; light?: string }
  /** 荒磯：うねる波と渦（浮彫） */
  | { kind: 'waves'; color: string; light?: string; v?: [number, number] }
  /** 鯉（浮彫） */
  | { kind: 'carp'; u: Us; color: string; light?: string }
  /** 細かな浮彫の地（全体を覆う渦と点） */
  | { kind: 'relief'; color: string; light?: string }
  /** 赤絵の網目と窓（仁阿弥道八の色絵） */
  | { kind: 'akaeNet' }
  /** 赤い花と鳥（尾形周平の色絵） */
  | { kind: 'kacho' }
  /** しだれ桜と柵（祇園の夜桜） */
  | { kind: 'shidare'; u: Us }
  /** 松の木 */
  | { kind: 'pine'; u: Us; color: string }
  /** 小さな菊の丸紋を散らす */
  | { kind: 'roundels'; n: number }
  /** 秋海棠の大きな葉と花 */
  | { kind: 'begonia'; u: Us; color: string }
  /** 菊の花の群れ（色絵） */
  | { kind: 'chrysanthemum'; u: Us }
  /** 蘭の葉と花 */
  | { kind: 'orchid'; u: Us; color: string }
  /** 竹 */
  | { kind: 'bamboo'; u: Us; color: string }
  /** 桜の花と葉（染付） */
  | { kind: 'sakura'; u: Us; color: string }
  /** 胴を巻く線 */
  | { kind: 'lines'; v: readonly number[]; color: string; w?: number };

/** 描き先の大きさと、u・v から canvas の位置への変換。asp = 縦の px ÷ 横の px（胴の上で丸が丸く見えるための縦の倍率） */
export interface PaintSpace {
  W: number;
  X: (u: number) => number;
  Y: (v: number) => number;
  asp: number;
}

type Ctx = CanvasRenderingContext2D;

/** 柄の形を決める乱数の元（paintMaster が置く） */
let seedRng: Rng = createRng(0);

/**
 * u の位置に、胴の上で縦横の比が正しく見える座標系を作って描く。周を跨いでも途切れないよう左右にも写す。
 * 写しが同じ形になるよう、draw には写しごとに同じ種から作り直した乱数を渡す
 */
function at(ctx: Ctx, s: PaintSpace, u: number, v: number, draw: (rng: Rng) => void, zoom = ZOOM) {
  const seed = seedRng.int(0, 0x3fffffff);
  for (const dx of [0, -s.W, s.W]) {
    ctx.save();
    ctx.translate(s.X(u) + dx, s.Y(v));
    ctx.scale(zoom, s.asp * zoom);
    draw(createRng(seed));
    ctx.restore();
  }
}

/** 柄の大きさの倍率（台のカメラは上から見るので、胴の柄は大きめに描く） */
const ZOOM = 1.5;

/** 線は、縦横の倍率に関係なく同じ太さで引く（縦に伸ばした座標のままだと、横の線だけ太くなるため）。太さは px */
function strokeFlat(ctx: Ctx) {
  const m = ctx.getTransform();
  ctx.resetTransform();
  ctx.stroke();
  ctx.setTransform(m);
}

/** 刻みの線：暗い溝と、下側の細い光 */
function incise(ctx: Ctx, path: () => void, w: number, color: string) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255, 240, 220, 0.18)';
  ctx.lineWidth = w;
  ctx.save();
  ctx.translate(0.6, 0.8);
  path();
  strokeFlat(ctx);
  ctx.restore();
  ctx.strokeStyle = color;
  path();
  strokeFlat(ctx);
}

/** 浮彫：光の当たる縁と影の縁をずらして重ねる */
function relief(ctx: Ctx, path: () => void, w: number, color: string, light = 'rgba(255, 245, 225, 0.3)') {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = w;
  ctx.strokeStyle = light;
  ctx.save();
  ctx.translate(-0.8, -0.8);
  path();
  strokeFlat(ctx);
  ctx.restore();
  ctx.strokeStyle = color;
  ctx.save();
  ctx.translate(0.8, 0.8);
  path();
  strokeFlat(ctx);
  ctx.restore();
}

/** 筆の跡の字 1 つ（読める字ではない）。線の列を返し、描くのは呼んだ側（刻みは同じ線を 2 回描くため） */
function glyph(rng: Rng, size: number): (ctx: Ctx) => void {
  const strokes: number[][] = [];
  const n = rng.int(3, 6);
  for (let i = 0; i < n; i++) {
    const x = rng.range(-0.4, 0.3) * size;
    const y = rng.range(-0.4, 0.3) * size;
    const k = rng.int(0, 3);
    if (k === 0) strokes.push([x, y, x + rng.range(0.3, 0.8) * size, y + rng.range(-0.05, 0.08) * size]);
    else if (k === 1) strokes.push([x, y, x + rng.range(-0.05, 0.08) * size, y + rng.range(0.3, 0.8) * size]);
    else if (k === 2) strokes.push([x, y, x - rng.range(0.2, 0.4) * size, y + rng.range(0.3, 0.5) * size]);
    else strokes.push([x, y, x + 0.3 * size, y + 0.1 * size, x + rng.range(0.2, 0.5) * size, y + rng.range(0.3, 0.6) * size]);
  }
  return (ctx) => {
    ctx.beginPath();
    for (const st of strokes) {
      ctx.moveTo(st[0]!, st[1]!);
      if (st.length === 4) ctx.lineTo(st[2]!, st[3]!);
      else ctx.quadraticCurveTo(st[2]!, st[3]!, st[4]!, st[5]!);
    }
  };
}

function script(ctx: Ctx, s: PaintSpace, rng: Rng, p: Extract<Paint, { kind: 'script' }>) {
  const [v0, v1] = p.v ?? [0.25, 0.8];
  const size = p.size ?? 9;
  const cols = p.cols ?? 5;
  const height = (s.Y(v0) - s.Y(v1)) / s.asp;
  const rows = Math.max(1, Math.floor(height / (size * 1.25)));
  for (const u of p.u) {
    // 字の形は先に決める（周を跨ぐ写しでも同じ字になるように）
    const text = Array.from({ length: cols }, (_, c) => {
      const n = c === cols - 1 ? rng.int(1, rows) : rows - (rng.chance(0.25) ? 1 : 0);
      return Array.from({ length: n }, () => glyph(rng, size));
    });
    at(
      ctx,
      s,
      u,
      v1,
      () => {
      text.forEach((col, c) => {
        // 縦書き：右の列から
        const x = ((cols - 1) / 2 - c) * size * 1.35;
        col.forEach((g, r) => {
          ctx.save();
          ctx.translate(x, size * 0.6 + r * size * 1.25);
          const path = () => g(ctx);
          if (p.incised) incise(ctx, path, size * 0.13, p.color);
          else {
            ctx.strokeStyle = p.color;
            ctx.lineWidth = size * 0.14;
            ctx.lineCap = 'round';
            path();
            strokeFlat(ctx);
          }
          ctx.restore();
        });
      });
      },
      1,
    );
  }
}

function mountains(ctx: Ctx, rng: Rng, w: number, h: number, color: string, fill?: string) {
  // 遠い山並み（薄く）と、近い尖った山。下に木と家と水辺
  for (const [base, top, alpha] of [[0.05, -0.5, 0.55], [0.22, -0.3, 1]] as const) {
    ctx.beginPath();
    ctx.moveTo(-w / 2, h * base);
    const peaks = rng.int(3, 4);
    for (let i = 0; i < peaks; i++) {
      const x0 = -w / 2 + (i / peaks) * w;
      const pw = w / peaks;
      const px = x0 + pw * rng.range(0.35, 0.65);
      const py = h * (top + rng.range(-0.1, 0.12));
      ctx.lineTo(px - pw * 0.12, py + h * 0.08);
      ctx.lineTo(px, py);
      ctx.lineTo(px + pw * 0.15, py + h * 0.1);
      ctx.lineTo(x0 + pw, h * (base - rng.range(0.05, 0.15)));
    }
    ctx.lineTo(w / 2, h * base);
    ctx.closePath();
    ctx.globalAlpha = alpha;
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    strokeFlat(ctx);
    // 山肌の皺
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const x = rng.range(-w / 2.4, w / 2.4);
      const y = h * rng.range(top + 0.1, base - 0.05);
      ctx.moveTo(x, y);
      ctx.lineTo(x + rng.range(-6, 6), y + h * 0.12);
    }
    strokeFlat(ctx);
    ctx.globalAlpha = 1;
  }
  // 木：幹と、葉の点
  for (let i = 0; i < 3; i++) {
    const x = rng.range(-w / 2.4, w / 2.4);
    const y = h * rng.range(0.25, 0.35);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.12);
    ctx.lineTo(x + rng.range(-3, 3), y - h * 0.12);
    strokeFlat(ctx);
    ctx.fillStyle = color;
    for (let j = 0; j < 7; j++) {
      ctx.beginPath();
      ctx.arc(x + rng.range(-6, 6), y - h * 0.12 + rng.range(-5, 3), rng.range(1.5, 2.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 家と水辺の線
  const hx = rng.range(-w / 4, w / 4);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.rect(hx, h * 0.3, 9, 6);
  ctx.moveTo(hx - 2, h * 0.3);
  ctx.lineTo(hx + 4.5, h * 0.24);
  ctx.lineTo(hx + 11, h * 0.3);
  for (let i = 0; i < 3; i++) {
    const y = h * (0.42 + i * 0.05);
    ctx.moveTo(-w / 2 + rng.range(0, w / 3), y);
    ctx.lineTo(rng.range(0, w / 2), y);
  }
  strokeFlat(ctx);
}

/** 枝（くねる折れ線）。終点の列を返す */
function branch(ctx: Ctx, rng: Rng, x: number, y: number, dx: number, dy: number, steps: number, w: number): [number, number][] {
  const tips: [number, number][] = [];
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 0; i < steps; i++) {
    x += dx + rng.range(-4, 4);
    y += dy + rng.range(-3, 3);
    ctx.lineTo(x, y);
    tips.push([x, y]);
  }
  ctx.lineWidth = w;
  strokeFlat(ctx);
  return tips;
}

function flower5(ctx: Ctx, x: number, y: number, r: number, fill: string, stroke?: string) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 0.8;
      strokeFlat(ctx);
    }
  }
}

function leaf(ctx: Ctx, x: number, y: number, len: number, wid: number, a: number, fill: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.5, wid, 0, 0);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

export function paintMaster(ctx: Ctx, s: PaintSpace, rng: Rng, paints: readonly Paint[]) {
  seedRng = rng;
  for (const p of paints) {
    switch (p.kind) {
      case 'script':
        script(ctx, s, rng, p);
        break;
      case 'landscape': {
        const [v0, v1] = p.v ?? [0.2, 0.8];
        const h = (s.Y(v0) - s.Y(v1)) / s.asp;
        for (const u of p.u) at(ctx, s, u, (v0 + v1) / 2, (rng) => mountains(ctx, rng, p.w ?? 120, h, p.color, p.fill));
        break;
      }
      case 'bark': {
        // 縦に走る割れ目と、節の輪
        ctx.strokeStyle = p.color;
        ctx.lineCap = 'round';
        for (let i = 0; i < 70; i++) {
          const x = rng.range(0, s.W);
          const y0 = s.Y(rng.range(0, 0.9));
          ctx.lineWidth = rng.range(1, 2.6);
          ctx.beginPath();
          ctx.moveTo(x, y0);
          ctx.bezierCurveTo(x + rng.range(-6, 6), y0 - 20, x + rng.range(-6, 6), y0 - 40, x + rng.range(-8, 8), y0 - rng.range(40, 90));
          strokeFlat(ctx);
        }
        for (let i = 0; i < 5; i++) {
          at(ctx, s, rng.next(), rng.range(0.25, 0.75), () => {
            ctx.lineWidth = 1.6;
            for (const r of [4, 7, 10]) {
              ctx.beginPath();
              ctx.ellipse(0, 0, r * 1.2, r, 0, 0, Math.PI * 2);
              strokeFlat(ctx);
            }
          });
        }
        break;
      }
      case 'plum':
        for (const u of p.u) {
          at(ctx, s, u, 0.66, (rng) => {
            ctx.strokeStyle = p.color;
            ctx.lineCap = 'round';
            const tips = branch(ctx, rng, -40, 30, 14, -9, 5, 3.2);
            branch(ctx, rng, tips[1]![0], tips[1]![1], 8, 8, 3, 2);
            for (const [x, y] of tips) flower5(ctx, x + rng.range(-4, 4), y + rng.range(-4, 4), 6, p.flower, p.color);
          });
        }
        break;
      case 'speckle':
        ctx.fillStyle = p.color;
        for (let i = 0; i < p.n; i++) {
          const r = rng.range(0.5, 1.6);
          ctx.fillRect(rng.range(0, s.W), rng.range(0, s.Y(0)), r, r * 1.6);
        }
        break;
      case 'swirl':
        for (let i = 0; i < p.n; i++) {
          const x0 = (i / p.n) * s.W;
          relief(
            ctx,
            () => {
              for (const dx of [0, -s.W, s.W]) {
                ctx.beginPath();
                ctx.moveTo(x0 + dx, s.Y(0.05));
                ctx.bezierCurveTo(x0 + dx + 40, s.Y(0.35), x0 + dx + 20, s.Y(0.7), x0 + dx + 90, s.Y(0.98));
              }
            },
            2.4,
            p.color,
            p.light,
          );
        }
        break;
      case 'dragon':
        for (const u of p.u) {
          at(ctx, s, u, 0.6, () => {
            // くねる胴と、鱗の点・頭・爪
            ctx.scale(1.5, 1.5);
            relief(
              ctx,
              () => {
                ctx.beginPath();
                ctx.moveTo(-34, 10);
                ctx.bezierCurveTo(-20, -16, -6, 16, 8, -4);
                ctx.bezierCurveTo(18, -16, 28, 2, 34, -8);
              },
              5,
              p.color,
              p.light,
            );
            relief(
              ctx,
              () => {
                ctx.beginPath();
                ctx.arc(36, -10, 5, 0, Math.PI * 2);
                for (const [x, y] of [[-20, 0], [0, 6], [20, -6]] as const) {
                  ctx.moveTo(x, y);
                  ctx.lineTo(x - 3, y + 9);
                }
              },
              2,
              p.color,
              p.light,
            );
          });
        }
        break;
      case 'waves': {
        const [v0, v1] = p.v ?? [0.3, 0.85];
        for (let i = 0; i < 9; i++) {
          at(ctx, s, i / 9 + rng.range(0, 0.04), rng.range(v0, v1), () => {
            relief(
              ctx,
              () => {
                ctx.beginPath();
                for (const r of [6, 11, 16]) ctx.arc(0, 0, r, Math.PI, Math.PI * 1.95);
                ctx.moveTo(-28, 4);
                ctx.quadraticCurveTo(0, -6, 28, 4);
              },
              2.2,
              p.color,
              p.light,
            );
          });
        }
        break;
      }
      case 'carp':
        for (const u of p.u) {
          at(ctx, s, u, 0.58, () => {
            relief(
              ctx,
              () => {
                ctx.beginPath();
                ctx.ellipse(0, 0, 22, 8, -0.3, 0, Math.PI * 2);
                ctx.moveTo(18, -8);
                ctx.lineTo(30, -18);
                ctx.lineTo(28, 0);
                ctx.closePath();
                ctx.moveTo(-4, -7);
                ctx.lineTo(4, -15);
                ctx.lineTo(8, -5);
              },
              2.4,
              p.color,
              p.light,
            );
          });
        }
        break;
      case 'relief':
        for (let i = 0; i < 80; i++) {
          at(ctx, s, rng.next(), rng.range(0.08, 0.92), (rng) => {
            relief(
              ctx,
              () => {
                ctx.beginPath();
                const r = rng.range(3, 7);
                ctx.arc(0, 0, r, 0, Math.PI * 1.6);
                ctx.moveTo(r + 2, 0);
                ctx.arc(0, 0, r + 2, 0, Math.PI * 0.8);
              },
              1.8,
              p.color,
              p.light,
            );
          });
        }
        break;
      case 'akaeNet': {
        const red = 'rgba(200, 62, 30, 0.9)';
        ctx.strokeStyle = red;
        ctx.lineWidth = 1.2;
        // 斜めの網目
        for (let x = -s.W; x < s.W * 2; x += 9) {
          ctx.beginPath();
          ctx.moveTo(x, s.Y(0.08));
          ctx.lineTo(x + 70, s.Y(0.85));
          ctx.moveTo(x + 70, s.Y(0.08));
          ctx.lineTo(x, s.Y(0.85));
          strokeFlat(ctx);
        }
        ctx.lineWidth = 3;
        for (const v of [0.86, 0.9, 0.06]) {
          ctx.beginPath();
          ctx.moveTo(0, s.Y(v));
          ctx.lineTo(s.W, s.Y(v));
          strokeFlat(ctx);
        }
        // 白い窓と、中の赤い花
        for (const u of [0.25, 0.5, 0.75, 0]) {
          at(ctx, s, u, 0.55, () => {
            ctx.beginPath();
            for (let i = 0; i < 4; i++) {
              const a = (i / 4) * Math.PI * 2;
              ctx.arc(Math.cos(a) * 12, Math.sin(a) * 12, 13, a - 1.4, a + 1.4);
            }
            ctx.closePath();
            ctx.fillStyle = '#f4efe4';
            ctx.fill();
            ctx.strokeStyle = 'rgba(180, 140, 50, 0.95)';
            ctx.lineWidth = 2;
            strokeFlat(ctx);
            ctx.strokeStyle = red;
            ctx.lineWidth = 2;
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.quadraticCurveTo(Math.cos(a + 0.4) * 8, Math.sin(a + 0.4) * 8, Math.cos(a) * 13, Math.sin(a) * 13);
              strokeFlat(ctx);
            }
          });
        }
        break;
      }
      case 'kacho': {
        const red = 'rgba(208, 48, 26, 0.92)';
        ctx.fillStyle = red;
        for (const v of [0.88, 0.82, 0.1]) ctx.fillRect(0, s.Y(v) - 2, s.W, 4);
        for (let i = 0; i < 7; i++) {
          at(ctx, s, i / 7 + rng.range(0, 0.05), rng.range(0.42, 0.7), () => {
            // 大きな赤い花（牡丹）と緑の葉
            for (let k = 0; k < 7; k++) {
              const a = (k / 7) * Math.PI * 2;
              leaf(ctx, 0, 0, 22, 10, a, red);
            }
            leaf(ctx, 14, 12, 22, 7, 0.6, 'rgba(40, 120, 70, 0.9)');
            leaf(ctx, -16, 9, 20, 7, 2.6, 'rgba(40, 120, 70, 0.9)');
          });
        }
        // 鳥：小さな胴と翼
        at(ctx, s, 0.3, 0.72, () => {
          ctx.fillStyle = 'rgba(40, 60, 120, 0.9)';
          ctx.beginPath();
          ctx.ellipse(0, 0, 9, 4, -0.2, 0, Math.PI * 2);
          ctx.fill();
          leaf(ctx, -2, -2, 12, 4, -2.2, 'rgba(40, 60, 120, 0.9)');
        });
        break;
      }
      case 'shidare':
        for (const u of p.u) {
          at(ctx, s, u, 0.66, (rng) => {
            const blue = 'rgba(40, 70, 150, 0.9)';
            ctx.strokeStyle = blue;
            ctx.lineCap = 'round';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, 30);
            ctx.lineTo(-2, -14);
            strokeFlat(ctx);
            // 垂れる枝と、赤茶の花の点
            ctx.lineWidth = 1;
            for (let i = 0; i < 12; i++) {
              const x0 = rng.range(-6, 6);
              const x1 = rng.range(-44, 44);
              ctx.beginPath();
              ctx.moveTo(x0, -16);
              ctx.quadraticCurveTo(x1 * 0.6, -26, x1, rng.range(6, 24));
              ctx.strokeStyle = blue;
              strokeFlat(ctx);
              for (let j = 0; j < 6; j++) {
                ctx.fillStyle = 'rgba(176, 82, 60, 0.85)';
                ctx.fillRect(x1 * (0.4 + j * 0.1) + rng.range(-3, 3), -18 + j * 6 + rng.range(-3, 3), 1.8, 1.8);
              }
            }
            // 柵
            ctx.lineWidth = 1.6;
            for (let x = -40; x <= 40; x += 8) {
              ctx.beginPath();
              ctx.moveTo(x, 26);
              ctx.lineTo(x, 36);
              strokeFlat(ctx);
            }
            ctx.beginPath();
            ctx.moveTo(-42, 29);
            ctx.lineTo(42, 29);
            strokeFlat(ctx);
          });
        }
        break;
      case 'pine':
        for (const u of p.u) {
          at(ctx, s, u, 0.62, () => {
            ctx.strokeStyle = p.color;
            ctx.fillStyle = p.color;
            ctx.lineCap = 'round';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(-4, 34);
            ctx.bezierCurveTo(12, 18, -14, 6, 4, -14);
            strokeFlat(ctx);
            // 横に張る松の葉の群れ
            for (const [x, y, w] of [[0, -18, 26], [-22, -4, 20], [20, 2, 22], [-14, 12, 14]] as const) {
              ctx.beginPath();
              ctx.ellipse(x, y, w, 6, 0, 0, Math.PI * 2);
              ctx.globalAlpha = 0.85;
              ctx.fill();
              ctx.globalAlpha = 1;
            }
          });
        }
        break;
      case 'roundels': {
        const colors = ['rgba(200, 60, 40, 0.95)', 'rgba(80, 150, 70, 0.95)', 'rgba(120, 80, 150, 0.95)'];
        for (let i = 0; i < p.n; i++) {
          at(ctx, s, (i + rng.range(0.1, 0.9)) / p.n, rng.range(0.4, 0.8), () => {
            ctx.strokeStyle = colors[i % 3]!;
            ctx.lineWidth = 2.4;
            for (let k = 0; k < 16; k++) {
              const a = (k / 16) * Math.PI * 2;
              ctx.beginPath();
              ctx.moveTo(Math.cos(a) * 3, Math.sin(a) * 3);
              ctx.lineTo(Math.cos(a) * 8, Math.sin(a) * 8);
              strokeFlat(ctx);
            }
            ctx.beginPath();
            ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
            strokeFlat(ctx);
          });
        }
        break;
      }
      case 'begonia':
        for (const u of p.u) {
          at(ctx, s, u, 0.58, (rng) => {
            ctx.scale(1.4, 1.4);
            for (const [x, y, a, l] of [[-10, 8, -2.8, 34], [6, 4, -0.4, 30], [-2, -6, -1.6, 24]] as const) {
              ctx.save();
              ctx.translate(x, y);
              ctx.rotate(a);
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.bezierCurveTo(l * 0.3, -l * 0.5, l, -l * 0.3, l, 0);
              ctx.bezierCurveTo(l, l * 0.3, l * 0.3, l * 0.5, 0, 0);
              ctx.fillStyle = p.color;
              ctx.globalAlpha = 0.85;
              ctx.fill();
              ctx.globalAlpha = 1;
              ctx.strokeStyle = 'rgba(240, 244, 250, 0.7)';
              ctx.lineWidth = 0.8;
              ctx.beginPath();
              ctx.moveTo(2, 0);
              ctx.lineTo(l * 0.9, 0);
              strokeFlat(ctx);
              ctx.restore();
            }
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 1.4;
            const tips = branch(ctx, rng, 4, -6, 6, -7, 4, 1.4);
            for (const [x, y] of tips) {
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(x, y, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
          });
        }
        ctx.fillStyle = p.color;
        ctx.fillRect(0, s.Y(0.12) - 3, s.W, 6);
        break;
      case 'chrysanthemum':
        for (const u of p.u) {
          for (let i = 0; i < 6; i++) {
            at(ctx, s, u + rng.range(-0.08, 0.08), rng.range(0.42, 0.8), () => {
              const white = i % 2 === 0;
              const r = white ? 17 : 10;
              ctx.strokeStyle = white ? 'rgba(170, 150, 90, 0.9)' : 'rgba(130, 90, 170, 0.9)';
              ctx.lineWidth = white ? 1.2 : 2;
              for (let k = 0; k < 20; k++) {
                const a = (k / 20) * Math.PI * 2;
                ctx.beginPath();
                ctx.moveTo(Math.cos(a) * 2, Math.sin(a) * 2);
                ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
                strokeFlat(ctx);
              }
              ctx.fillStyle = 'rgba(210, 170, 60, 0.95)';
              ctx.beginPath();
              ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
              ctx.fill();
              leaf(ctx, r * 0.6, r * 0.8, 12, 4, 0.8, 'rgba(70, 130, 70, 0.9)');
            });
          }
        }
        break;
      case 'orchid':
        for (const u of p.u) {
          at(ctx, s, u, 0.56, () => {
            ctx.fillStyle = p.color;
            for (const [a, l] of [[-2.6, 46], [-2.2, 38], [-1.0, 30], [-0.5, 40]] as const) leaf(ctx, 0, 14, l, 5, a, p.color);
            for (let i = 0; i < 3; i++) leaf(ctx, 8 + i * 6, -4 - i * 4, 12, 4, -0.6 + i * 0.5, p.color);
          });
        }
        break;
      case 'bamboo':
        for (const u of p.u) {
          at(ctx, s, u, 0.58, (rng) => {
            ctx.strokeStyle = p.color;
            ctx.lineCap = 'butt';
            for (const [x, w] of [[-8, 4], [6, 3]] as const) {
              ctx.lineWidth = w;
              for (let y = 38; y > -38; y -= 14) {
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x + 1, y - 12);
                strokeFlat(ctx);
              }
            }
            for (let i = 0; i < 9; i++) {
              leaf(ctx, rng.range(-10, 10), rng.range(-30, 20), rng.range(16, 26), 3.5, rng.range(-0.6, 0.6) + (i % 2 ? 0 : Math.PI), p.color);
            }
          });
        }
        break;
      case 'sakura':
        for (const u of p.u) {
          at(ctx, s, u, 0.62, (rng) => {
            for (let i = 0; i < 6; i++) {
              const x = rng.range(-26, 26);
              const y = rng.range(-20, 20);
              flower5(ctx, x, y, 11, 'rgba(255, 255, 255, 0)', p.color);
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(x, y, 1.5, 0, Math.PI * 2);
              ctx.fill();
            }
            for (let i = 0; i < 6; i++) leaf(ctx, rng.range(-30, 30), rng.range(-24, 26), 16, 5, rng.range(0, Math.PI * 2), p.color);
          });
        }
        break;
      case 'lines':
        ctx.fillStyle = p.color;
        for (const v of p.v) ctx.fillRect(0, s.Y(v) - (p.w ?? 2) / 2, s.W, p.w ?? 2);
        break;
    }
  }
}
