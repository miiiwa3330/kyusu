// 急須の形を「網目の面」で持つ。割れていない形も、割れた破片も、同じ網目から作る
// （割れたときの破片の模様・厚み・断面が、割れる前とぴったり合うようにするため）
import * as THREE from 'three';

/** 材質の番号（Mesh の material 配列の位置）。破片の山にまとめるときもこの番号で分ける */
export const MAT_GLAZE = 0;
/** 割れた断面（素地の明るい土） */
export const MAT_CLAY = 1;
export const MAT_RATTAN = 2;
/** 内側の面（釉のない本体の色） */
export const MAT_INNER = 3;
export const MAT_COUNT = 4;

/** 回転体の網目。nu × nv のマス（点は (nu+1) × (nv+1)） */
export interface Surface {
  nu: number;
  nv: number;
  pos: Float32Array;
  nrm: Float32Array;
  uv: Float32Array;
  thickness: number;
  /** 最初の行・最後の行が開いた縁か（縁なら断面の壁を作る） */
  openStart: boolean;
  openEnd: boolean;
}

export interface RevolveOptions {
  nu: number;
  thickness: number;
  openStart: boolean;
  openEnd: boolean;
  /** 半径の揺らぎ（歪み）。θ と v（0〜1）から倍率を返す */
  warp?: (theta: number, v: number) => number;
  /** 行 j の uv の v */
  uvV: (j: number, y: number) => number;
}

/** 断面の形（[r, y] の列）を y 軸のまわりに回した網目 */
export function revolve(profile: readonly [number, number][], o: RevolveOptions): Surface {
  const nu = o.nu;
  const nv = profile.length - 1;
  const n = (nu + 1) * (nv + 1);
  const pos = new Float32Array(n * 3);
  const nrm = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  const ymin = Math.min(...profile.map((p) => p[1]));
  const ymax = Math.max(...profile.map((p) => p[1]));
  for (let j = 0; j <= nv; j++) {
    const [r, y] = profile[j]!;
    const prev = profile[Math.max(0, j - 1)]!;
    const next = profile[Math.min(nv, j + 1)]!;
    const tr = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const len = Math.hypot(tr, ty) || 1;
    const nr = ty / len;
    const ny = -tr / len;
    const v = ymax > ymin ? (y - ymin) / (ymax - ymin) : 0;
    for (let i = 0; i <= nu; i++) {
      const theta = (i / nu) * Math.PI * 2;
      const w = o.warp ? o.warp(theta, v) : 1;
      const k = j * (nu + 1) + i;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      pos[k * 3] = r * w * c;
      pos[k * 3 + 1] = y;
      pos[k * 3 + 2] = r * w * s;
      nrm[k * 3] = nr * c;
      nrm[k * 3 + 1] = ny;
      nrm[k * 3 + 2] = nr * s;
      // 外から見て左から右へ u が進むように（θ は外から見ると右から左へ回るため反転）
      uv[k * 2] = 1 - i / nu;
      uv[k * 2 + 1] = o.uvV(j, y);
    }
  }
  // 半径を θ で変えたとき（角・筋・歪み）は、断面から求めた法線では光の当たり方が合わないので、網目から求め直す
  if (o.warp) {
    const P = (i: number, j: number) => ((j * (nu + 1) + (((i % nu) + nu) % nu)) * 3);
    const out = new Float32Array(nrm.length);
    for (let j = 0; j <= nv; j++) {
      const j0 = Math.max(0, j - 1);
      const j1 = Math.min(nv, j + 1);
      for (let i = 0; i <= nu; i++) {
        const k = (j * (nu + 1) + i) * 3;
        const a = P(i + 1, j), b = P(i - 1, j), c = P(i, j1), d = P(i, j0);
        const ux = pos[a]! - pos[b]!, uy = pos[a + 1]! - pos[b + 1]!, uz = pos[a + 2]! - pos[b + 2]!;
        const vx = pos[c]! - pos[d]!, vy = pos[c + 1]! - pos[d + 1]!, vz = pos[c + 2]! - pos[d + 2]!;
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz);
        // 底の中心など、面積のない所は断面の法線のまま
        if (l < 1e-9) {
          out[k] = nrm[k]!;
          out[k + 1] = nrm[k + 1]!;
          out[k + 2] = nrm[k + 2]!;
          continue;
        }
        nx /= l;
        ny /= l;
        nz /= l;
        if (nx * nrm[k]! + ny * nrm[k + 1]! + nz * nrm[k + 2]! < 0) {
          nx = -nx;
          ny = -ny;
          nz = -nz;
        }
        out[k] = nx;
        out[k + 1] = ny;
        out[k + 2] = nz;
      }
    }
    nrm.set(out);
  }
  return { nu, nv, pos, nrm, uv, thickness: o.thickness, openStart: o.openStart, openEnd: o.openEnd };
}

const ZERO_UV: readonly [number, number] = [0, 0];

/** 材質ごとに三角形をためる入れ物 */
export class TriBuckets {
  pos: number[][] = Array.from({ length: MAT_COUNT }, () => []);
  nrm: number[][] = Array.from({ length: MAT_COUNT }, () => []);
  uv: number[][] = Array.from({ length: MAT_COUNT }, () => []);

  /** 三角形を足す。向きは「外向きの法線」に合わせて自動でそろえる（面の裏返りを防ぐ） */
  tri(
    mat: number,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    na: THREE.Vector3,
    nb: THREE.Vector3,
    nc: THREE.Vector3,
    uva: readonly [number, number] = ZERO_UV,
    uvb: readonly [number, number] = ZERO_UV,
    uvc: readonly [number, number] = ZERO_UV,
  ) {
    _e1.subVectors(b, a);
    _e2.subVectors(c, a);
    _fn.crossVectors(_e1, _e2);
    if (_fn.lengthSq() < 1e-14) return;
    _avg.copy(na).add(nb).add(nc);
    const P = this.pos[mat]!;
    const N = this.nrm[mat]!;
    const U = this.uv[mat]!;
    // 向きをそろえる：外向きの法線と逆なら b と c を入れ替える（関数を作らずに直接積む。割るたびに数千回呼ぶ）
    const flip = _fn.dot(_avg) < 0;
    const q = flip ? c : b;
    const r = flip ? b : c;
    const nq = flip ? nc : nb;
    const nr = flip ? nb : nc;
    const uq = flip ? uvc : uvb;
    const ur = flip ? uvb : uvc;
    P.push(a.x, a.y, a.z, q.x, q.y, q.z, r.x, r.y, r.z);
    N.push(na.x, na.y, na.z, nq.x, nq.y, nq.z, nr.x, nr.y, nr.z);
    U.push(uva[0], uva[1], uq[0], uq[1], ur[0], ur[1]);
  }

  /** 平らな面（断面の壁など）。法線は向きのヒント（外側）に合わせる */
  flatQuad(mat: number, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, outward: THREE.Vector3) {
    const n = _qn;
    _e1.subVectors(b, a);
    _e2.subVectors(d, a);
    n.crossVectors(_e1, _e2);
    if (n.lengthSq() < 1e-14) {
      _e1.subVectors(c, b);
      _e2.subVectors(d, b);
      n.crossVectors(_e1, _e2);
    }
    n.normalize();
    if (n.dot(outward) < 0) n.negate();
    this.tri(mat, a, b, c, n, n, n);
    this.tri(mat, a, c, d, n, n, n);
  }

  isEmpty() {
    return this.pos.every((p) => p.length === 0);
  }

  /** 中心をずらす（破片をその重心のまわりで回すため） */
  translate(dx: number, dy: number, dz: number) {
    for (const P of this.pos) {
      for (let i = 0; i < P.length; i += 3) {
        P[i]! += dx;
        P[i + 1]! += dy;
        P[i + 2]! += dz;
      }
    }
  }

  centroid(): THREE.Vector3 {
    const c = new THREE.Vector3();
    let n = 0;
    for (const P of this.pos) {
      for (let i = 0; i < P.length; i += 3) {
        c.x += P[i]!;
        c.y += P[i + 1]!;
        c.z += P[i + 2]!;
        n++;
      }
    }
    return n ? c.divideScalar(n) : c;
  }

  toGeometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const total = this.pos.reduce((s, p) => s + p.length / 3, 0);
    const pos = new Float32Array(total * 3);
    const nrm = new Float32Array(total * 3);
    const uv = new Float32Array(total * 2);
    let start = 0;
    for (let m = 0; m < MAT_COUNT; m++) {
      const count = this.pos[m]!.length / 3;
      if (count === 0) continue;
      pos.set(this.pos[m]!, start * 3);
      nrm.set(this.nrm[m]!, start * 3);
      uv.set(this.uv[m]!, start * 2);
      g.addGroup(start, count, m);
      start += count;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _fn = new THREE.Vector3();
const _avg = new THREE.Vector3();
const _qn = new THREE.Vector3();

// ───── 割れ目を平らな面で切る（2026-12-07） ─────
// 以前は網目の三角形を丸ごと破片に振り分けていたので、割れ目が三角形の縁に沿った細かい段々になっていた。
// いまは破片の種（seed）どうしの間の「境の面」で三角形を切り、割れ目をまっすぐな線にする。
// 境の面には少しだけうねりを足し、定規で引いたような線にならないようにする（docs/devlog/entries/2026-12-07-shatter-planes.md）

/** 多角形の頂点 1 つ分：位置・法線・uv（8 個の数） */
const STRIDE = 8;
const MAX_POLY = 24;
const polyA = new Float64Array(MAX_POLY * STRIDE);
const polyB = new Float64Array(MAX_POLY * STRIDE);
const flagA = new Uint8Array(MAX_POLY);
const flagB = new Uint8Array(MAX_POLY);
const fval = new Float64Array(MAX_POLY);
const triIn = new Float64Array(3 * STRIDE);
const triFlags = new Uint8Array(3);
const _pa = new THREE.Vector3();
const _pb = new THREE.Vector3();
const _pc = new THREE.Vector3();
const _na = new THREE.Vector3();
const _nb = new THREE.Vector3();
const _nc = new THREE.Vector3();
const _ia = new THREE.Vector3();
const _ib = new THREE.Vector3();
const _ic = new THREE.Vector3();
const _id = new THREE.Vector3();
const _out = new THREE.Vector3();
const _ma = new THREE.Vector3();
const _mb = new THREE.Vector3();
const _mc = new THREE.Vector3();
const _uva: [number, number] = [0, 0];
const _uvb: [number, number] = [0, 0];
const _uvc: [number, number] = [0, 0];

export interface ShardSeeds {
  /** 種の位置（網目と同じ座標） */
  pts: readonly THREE.Vector3[];
  /** 境の面のうねりの大きさ（網目の座標の長さ） */
  wobble: number;
  /** うねりの向きと位相（毎回の割れ方を変える） */
  phase: number;
}

/**
 * 網目から形を作る。seeds がなければ割れていない 1 個の形、あれば種ごとの破片（外の面・内の面・断面の壁）。
 * 断面の壁は、切った線と、開いた縁（口など）にだけ作る
 */
export function buildShards(s: Surface, seeds: ShardSeeds | null = null): TriBuckets[] {
  const { nu, nv, pos, nrm, uv, thickness: t } = s;
  const K = seeds ? seeds.pts.length : 1;
  const out = Array.from({ length: K }, () => new TriBuckets());
  const sp = seeds ? seeds.pts : [];
  const sd = new Float64Array(K);
  const cand = new Int32Array(K);
  const wob = seeds ? seeds.wobble : 0;
  const ph = seeds ? seeds.phase : 0;

  const load = (slot: number, k: number) => {
    const o = slot * STRIDE;
    triIn[o] = pos[k * 3]!;
    triIn[o + 1] = pos[k * 3 + 1]!;
    triIn[o + 2] = pos[k * 3 + 2]!;
    triIn[o + 3] = nrm[k * 3]!;
    triIn[o + 4] = nrm[k * 3 + 1]!;
    triIn[o + 5] = nrm[k * 3 + 2]!;
    triIn[o + 6] = uv[k * 2]!;
    triIn[o + 7] = uv[k * 2 + 1]!;
  };

  /** 種 a と b の境の面からの符号つきの距離（負なら a の側）。うねりは a と b を入れ替えると符号が逆になる */
  const field = (P: Float64Array, o: number, a: number, b: number): number => {
    const A = sp[a]!;
    const B = sp[b]!;
    const x = P[o]!, y = P[o + 1]!, z = P[o + 2]!;
    const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    let f = (2 * (x * dx + y * dy + z * dz) + (A.x * A.x + A.y * A.y + A.z * A.z) - (B.x * B.x + B.y * B.y + B.z * B.z)) / (2 * len);
    if (wob > 0) {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const q = ph + lo * 1.7 + hi * 3.1;
      const w = Math.sin(x * 23 + y * 7 + z * 17 + q) + 0.5 * Math.sin(x * -11 + y * 31 + z * 5 + q * 1.9);
      f += (a < b ? 1 : -1) * wob * w;
    }
    return f;
  };

  /** 多角形 src（n 個）を、種 a の側（field <= 0）だけ残して dst に入れる。返り値は残った頂点の数 */
  const clip = (src: Float64Array, sf: Uint8Array, n: number, dst: Float64Array, df: Uint8Array, a: number, b: number): number => {
    let allIn = true;
    let allOut = true;
    for (let i = 0; i < n; i++) {
      const f = field(src, i * STRIDE, a, b);
      fval[i] = f;
      if (f > 0) allIn = false;
      else allOut = false;
    }
    if (allOut) return 0;
    if (allIn) {
      dst.set(src.subarray(0, n * STRIDE));
      df.set(sf.subarray(0, n));
      return n;
    }
    let m = 0;
    for (let i = 0; i < n && m < MAX_POLY - 1; i++) {
      const j = (i + 1) % n;
      const fp = fval[i]!;
      const fq = fval[j]!;
      const pIn = fp <= 0;
      const qIn = fq <= 0;
      if (pIn) {
        dst.set(src.subarray(i * STRIDE, i * STRIDE + STRIDE), m * STRIDE);
        df[m++] = sf[i]!;
      }
      if (pIn !== qIn) {
        const k = fp / (fp - fq);
        const o = m * STRIDE;
        for (let c = 0; c < STRIDE; c++) dst[o + c] = src[i * STRIDE + c]! + (src[j * STRIDE + c]! - src[i * STRIDE + c]!) * k;
        // 出ていく点からの辺は切り口（壁を作る）、入ってくる点からの辺は元の辺の続き
        df[m++] = pIn ? 1 : sf[i]!;
      }
    }
    return m;
  };

  const vtx = (P: Float64Array, i: number, p: THREE.Vector3, n: THREE.Vector3, uvOut: [number, number]) => {
    const o = i * STRIDE;
    p.set(P[o]!, P[o + 1]!, P[o + 2]!);
    n.set(P[o + 3]!, P[o + 4]!, P[o + 5]!).normalize();
    uvOut[0] = P[o + 6]!;
    uvOut[1] = P[o + 7]!;
  };

  /** 多角形を 1 つの破片に足す（外の面・内の面・印のついた辺の壁） */
  const emit = (P: Float64Array, F: Uint8Array, n: number, b: TriBuckets) => {
    vtx(P, 0, _pa, _na, _uva);
    _ia.copy(_pa).addScaledVector(_na, -t);
    for (let i = 1; i < n - 1; i++) {
      vtx(P, i, _pb, _nb, _uvb);
      vtx(P, i + 1, _pc, _nc, _uvc);
      b.tri(MAT_GLAZE, _pa, _pb, _pc, _na, _nb, _nc, _uva, _uvb, _uvc);
      _ib.copy(_pb).addScaledVector(_nb, -t);
      _ic.copy(_pc).addScaledVector(_nc, -t);
      b.tri(MAT_INNER, _ia, _ib, _ic, _ma.copy(_na).negate(), _mb.copy(_nb).negate(), _mc.copy(_nc).negate());
    }
    let walls = false;
    for (let i = 0; i < n; i++) if (F[i]) walls = true;
    if (!walls) return;
    // 多角形の中心（壁の外向きのヒント）
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < n; i++) {
      cx += P[i * STRIDE]!;
      cy += P[i * STRIDE + 1]!;
      cz += P[i * STRIDE + 2]!;
    }
    cx /= n;
    cy /= n;
    cz /= n;
    for (let i = 0; i < n; i++) {
      if (!F[i]) continue;
      const j = (i + 1) % n;
      vtx(P, i, _pb, _nb, _uvb);
      vtx(P, j, _pc, _nc, _uvc);
      _ib.copy(_pb).addScaledVector(_nb, -t);
      _id.copy(_pc).addScaledVector(_nc, -t);
      _out.set((_pb.x + _pc.x) / 2 - cx, (_pb.y + _pc.y) / 2 - cy, (_pb.z + _pc.z) / 2 - cz);
      b.flatQuad(MAT_CLAY, _pb, _pc, _id, _ib, _out);
    }
  };

  const triangle = () => {
    if (!seeds) {
      flagA.set(triFlags);
      polyA.set(triIn);
      emit(polyA, flagA, 3, out[0]!);
      return;
    }
    // 三角形の中心と、そこからいちばん遠い頂点までの長さ
    const cx = (triIn[0]! + triIn[8]! + triIn[16]!) / 3;
    const cy = (triIn[1]! + triIn[9]! + triIn[17]!) / 3;
    const cz = (triIn[2]! + triIn[10]! + triIn[18]!) / 3;
    let R = 0;
    // Math.hypot は遅いので平方根で測る（割るたびに数万回呼ぶ）
    for (let v = 0; v < 3; v++) {
      const dx = triIn[v * 8]! - cx, dy = triIn[v * 8 + 1]! - cy, dz = triIn[v * 8 + 2]! - cz;
      R = Math.max(R, Math.sqrt(dx * dx + dy * dy + dz * dz));
    }
    let dmin = Infinity;
    for (let k = 0; k < K; k++) {
      const q = sp[k]!;
      const dx = q.x - cx, dy = q.y - cy, dz = q.z - cz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      sd[k] = d;
      if (d < dmin) dmin = d;
    }
    // 三角形のどこかでいちばん近くなりうる種だけを候補にする（うねりの分の余裕も足す）
    let nc = 0;
    for (let k = 0; k < K; k++) if (sd[k]! <= dmin + 2 * R + 3 * wob) cand[nc++] = k;
    if (nc === 1) {
      flagA.set(triFlags);
      polyA.set(triIn);
      emit(polyA, flagA, 3, out[cand[0]!]!);
      return;
    }
    for (let ci = 0; ci < nc; ci++) {
      const a = cand[ci]!;
      polyA.set(triIn);
      flagA.set(triFlags);
      let n = 3;
      let src = polyA, sf = flagA, dst = polyB, df = flagB;
      for (let cj = 0; cj < nc && n > 0; cj++) {
        if (cj === ci) continue;
        n = clip(src, sf, n, dst, df, a, cand[cj]!);
        [src, dst] = [dst, src];
        [sf, df] = [df, sf];
      }
      if (n >= 3) emit(src, sf, n, out[a]!);
    }
  };

  const idx = (i: number, j: number) => j * (nu + 1) + i;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      // 右下の三角形 (a0, a1, a2)：下の辺が開いた縁なら壁
      load(0, idx(i, j));
      load(1, idx(i + 1, j));
      load(2, idx(i + 1, j + 1));
      triFlags[0] = j === 0 && s.openStart ? 1 : 0;
      triFlags[1] = 0;
      triFlags[2] = 0;
      triangle();
      // 左上の三角形 (a0, a2, a3)：上の辺が開いた縁なら壁
      load(0, idx(i, j));
      load(1, idx(i + 1, j + 1));
      load(2, idx(i, j + 1));
      triFlags[0] = 0;
      triFlags[1] = j === nv - 1 && s.openEnd ? 1 : 0;
      triFlags[2] = 0;
      triangle();
    }
  }
  return out;
}

/**
 * 割れていない形を、網目から直接作る（外の面・内の面・開いた縁の壁）。
 * 割るとき用の buildShards より軽い（頂点を共有する。急須を出すたびに作るので、古いスマホのために軽くする）
 */
export function buildIntact(s: Surface): THREE.BufferGeometry {
  const { nu, nv, pos, nrm, uv, thickness: t } = s;
  const n = (nu + 1) * (nv + 1);
  const rims = (s.openStart ? 1 : 0) + (s.openEnd ? 1 : 0);
  const total = n * 2 + rims * (nu + 1) * 2;
  const P = new Float32Array(total * 3);
  const N = new Float32Array(total * 3);
  const U = new Float32Array(total * 2);
  // 外の面
  P.set(pos, 0);
  N.set(nrm, 0);
  U.set(uv, 0);
  // 内の面（法線の逆へ厚みの分だけ）
  for (let k = 0; k < n; k++) {
    for (let c = 0; c < 3; c++) {
      P[(n + k) * 3 + c] = pos[k * 3 + c]! - nrm[k * 3 + c]! * t;
      N[(n + k) * 3 + c] = -nrm[k * 3 + c]!;
    }
  }
  const idx = (i: number, j: number) => j * (nu + 1) + i;
  // 面の向き：最初の面積のあるマスで、三角形の向きと外向きの法線を比べて決める
  let flip = false;
  outer: for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = idx(i, j), b = idx(i + 1, j), c = idx(i + 1, j + 1);
      _e1.set(pos[b * 3]! - pos[a * 3]!, pos[b * 3 + 1]! - pos[a * 3 + 1]!, pos[b * 3 + 2]! - pos[a * 3 + 2]!);
      _e2.set(pos[c * 3]! - pos[a * 3]!, pos[c * 3 + 1]! - pos[a * 3 + 1]!, pos[c * 3 + 2]! - pos[a * 3 + 2]!);
      _fn.crossVectors(_e1, _e2);
      if (_fn.lengthSq() < 1e-12) continue;
      flip = _fn.x * nrm[a * 3]! + _fn.y * nrm[a * 3 + 1]! + _fn.z * nrm[a * 3 + 2]! < 0;
      break outer;
    }
  }
  const glaze: number[] = [];
  const inner: number[] = [];
  const clay: number[] = [];
  const quad = (out: number[], a: number, b: number, c: number, d: number, f: boolean) => {
    if (f) out.push(a, c, b, a, d, c);
    else out.push(a, b, c, a, c, d);
  };
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = idx(i, j), b = idx(i + 1, j), c = idx(i + 1, j + 1), d = idx(i, j + 1);
      quad(glaze, a, b, c, d, flip);
      quad(inner, n + a, n + b, n + c, n + d, !flip);
    }
  }
  // 開いた縁の壁（外の輪と内の輪をつなぐ帯。法線は断面の線の向き）
  let base = n * 2;
  const rim = (j: number, dir: 1 | -1) => {
    const jj = j - dir;
    for (let i = 0; i <= nu; i++) {
      const k = idx(i, j);
      const kk = idx(i, jj);
      const tx = pos[k * 3]! - pos[kk * 3]!, ty = pos[k * 3 + 1]! - pos[kk * 3 + 1]!, tz = pos[k * 3 + 2]! - pos[kk * 3 + 2]!;
      const l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      for (let side = 0; side < 2; side++) {
        const v = base + i * 2 + side;
        const src = side === 0 ? k : n + k;
        P[v * 3] = P[src * 3]!;
        P[v * 3 + 1] = P[src * 3 + 1]!;
        P[v * 3 + 2] = P[src * 3 + 2]!;
        N[v * 3] = tx / l;
        N[v * 3 + 1] = ty / l;
        N[v * 3 + 2] = tz / l;
      }
    }
    for (let i = 0; i < nu; i++) {
      const o0 = base + i * 2, i0 = o0 + 1, o1 = base + (i + 1) * 2, i1 = o1 + 1;
      // 縁の帯の向きは、法線（断面の線の向き）に合わせて三角形ごとに決める
      _e1.set(P[o1 * 3]! - P[o0 * 3]!, P[o1 * 3 + 1]! - P[o0 * 3 + 1]!, P[o1 * 3 + 2]! - P[o0 * 3 + 2]!);
      _e2.set(P[i0 * 3]! - P[o0 * 3]!, P[i0 * 3 + 1]! - P[o0 * 3 + 1]!, P[i0 * 3 + 2]! - P[o0 * 3 + 2]!);
      _fn.crossVectors(_e1, _e2);
      const f = _fn.x * N[o0 * 3]! + _fn.y * N[o0 * 3 + 1]! + _fn.z * N[o0 * 3 + 2]! < 0;
      if (f) clay.push(o0, i0, o1, o1, i0, i1);
      else clay.push(o0, o1, i0, o1, i1, i0);
    }
    base += (nu + 1) * 2;
  };
  if (s.openStart) rim(0, -1);
  if (s.openEnd) rim(nv, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  const index = [...glaze, ...inner, ...clay];
  g.setIndex(index);
  g.addGroup(0, glaze.length, MAT_GLAZE);
  g.addGroup(glaze.length, inner.length, MAT_INNER);
  g.addGroup(glaze.length + inner.length, clay.length, MAT_CLAY);
  g.computeBoundingSphere();
  return g;
}

/** 網目の頂点からいくつかを種に選ぶ。near の近くに多く、遠くはまばら（叩いた所ほど細かく割れる） */
export function pickSeeds(s: Surface, count: number, near: THREE.Vector3, focusBias: number, rand: () => number): THREE.Vector3[] {
  const n = s.pos.length / 3;
  const pts: THREE.Vector3[] = [];
  const P = (k: number) => new THREE.Vector3(s.pos[k * 3], s.pos[k * 3 + 1], s.pos[k * 3 + 2]);
  // 叩いた点に近い頂点 40 個
  const order: { k: number; d: number }[] = [];
  for (let k = 0; k < n; k++) {
    const dx = s.pos[k * 3]! - near.x, dy = s.pos[k * 3 + 1]! - near.y, dz = s.pos[k * 3 + 2]! - near.z;
    order.push({ k, d: dx * dx + dy * dy + dz * dz });
  }
  order.sort((a, b) => a.d - b.d);
  const nearest = order.slice(0, 40);
  for (let c = 0; c < count; c++) {
    const k = rand() < focusBias ? nearest[Math.floor(Math.pow(rand(), 1.6) * nearest.length)]!.k : Math.floor(rand() * n);
    const p = P(k);
    // 頂点の上にぴったり乗らないよう、少しずらす
    p.x += (rand() - 0.5) * 0.05;
    p.y += (rand() - 0.5) * 0.05;
    p.z += (rand() - 0.5) * 0.05;
    // 近すぎる種は割れ目が細かくなりすぎるので、少し離す
    if (pts.some((q) => q.distanceToSquared(p) < 0.0016)) continue;
    pts.push(p);
  }
  return pts;
}

export interface TubeOptions {
  radial: number;
  /** 外側の材質 */
  mat: number;
  uv: [number, number];
  /** 中空にするなら厚み（内側は土の色） */
  hollow?: number;
  capStart?: boolean;
  capEnd?: boolean;
  /** 先を丸める */
  roundEnd?: boolean;
  /** 最後の輪をぎざぎざにする（欠け） */
  jagEnd?: (k: number) => number;
}

/** 太さの変わる管（注ぎ口・取っ手）。points と radii は同じ長さ */
export function tube(points: THREE.Vector3[], radii: number[], o: TubeOptions): TriBuckets {
  const b = new TriBuckets();
  const pts = points.map((p) => p.clone());
  const rs = radii.slice();
  // 先を丸める：輪を足して半径を小さくしていく
  if (o.roundEnd) {
    const last = pts[pts.length - 1]!;
    const dir = last.clone().sub(pts[pts.length - 2]!).normalize();
    const r = rs[rs.length - 1]!;
    for (let k = 1; k <= 4; k++) {
      const a = (k / 4) * (Math.PI / 2);
      pts.push(last.clone().addScaledVector(dir, Math.sin(a) * r));
      rs.push(Math.max(0.0001, Math.cos(a) * r));
    }
  }
  const n = pts.length;
  // 平行移動の枠（ねじれない枠）
  const tangents = pts.map((_, i) => pts[Math.min(n - 1, i + 1)]!.clone().sub(pts[Math.max(0, i - 1)]!).normalize());
  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];
  let ref = Math.abs(tangents[0]!.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  let nrm0 = new THREE.Vector3().crossVectors(tangents[0]!, ref).normalize();
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      const axis = new THREE.Vector3().crossVectors(tangents[i - 1]!, tangents[i]!);
      const l = axis.length();
      if (l > 1e-6) {
        const ang = Math.acos(THREE.MathUtils.clamp(tangents[i - 1]!.dot(tangents[i]!), -1, 1));
        nrm0 = nrm0.clone().applyAxisAngle(axis.divideScalar(l), ang);
      }
    }
    normals.push(nrm0.clone());
    binormals.push(new THREE.Vector3().crossVectors(tangents[i]!, nrm0).normalize());
  }
  ref = new THREE.Vector3();
  const ring = (i: number, rScale: number, k: number) => {
    const a = (k / o.radial) * Math.PI * 2;
    let r = rs[i]! * rScale;
    if (o.jagEnd && i === n - 1) r *= o.jagEnd(k);
    const dir = normals[i]!.clone().multiplyScalar(Math.cos(a)).addScaledVector(binormals[i]!, Math.sin(a));
    return { p: pts[i]!.clone().addScaledVector(dir, r), n: dir };
  };
  const innerScale = (i: number) => (o.hollow ? Math.max(0.2, 1 - o.hollow / rs[i]!) : 0);
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < o.radial; k++) {
      const A = ring(i, 1, k), B = ring(i, 1, k + 1), C = ring(i + 1, 1, k + 1), D = ring(i + 1, 1, k);
      b.tri(o.mat, A.p, B.p, C.p, A.n, B.n, C.n, o.uv, o.uv, o.uv);
      b.tri(o.mat, A.p, C.p, D.p, A.n, C.n, D.n, o.uv, o.uv, o.uv);
      if (o.hollow) {
        const a = ring(i, innerScale(i), k), bb = ring(i, innerScale(i), k + 1);
        const c = ring(i + 1, innerScale(i + 1), k + 1), d = ring(i + 1, innerScale(i + 1), k);
        b.tri(MAT_INNER, a.p, bb.p, c.p, a.n.clone().negate(), bb.n.clone().negate(), c.n.clone().negate());
        b.tri(MAT_INNER, a.p, c.p, d.p, a.n.clone().negate(), c.n.clone().negate(), d.n.clone().negate());
      }
    }
  }
  // 端のふた（中空なら輪、中実なら円）
  const cap = (i: number, outward: THREE.Vector3) => {
    for (let k = 0; k < o.radial; k++) {
      const A = ring(i, 1, k), B = ring(i, 1, k + 1);
      if (o.hollow) {
        const a = ring(i, innerScale(i), k), bb = ring(i, innerScale(i), k + 1);
        b.flatQuad(MAT_CLAY, A.p, B.p, bb.p, a.p, outward);
      } else {
        b.tri(MAT_CLAY, pts[i]!, A.p, B.p, outward, outward, outward);
      }
    }
  };
  if (o.capStart) cap(0, tangents[0]!.clone().negate());
  if (o.capEnd) cap(n - 1, tangents[n - 1]!.clone());
  return b;
}

/** 形の uv を全部 1 点（無地の帯）に向ける */
export function plainUv(g: THREE.BufferGeometry, uv: [number, number]) {
  const a = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < a.count; i++) a.setXY(i, uv[0], uv[1]);
  a.needsUpdate = true;
  return g;
}
