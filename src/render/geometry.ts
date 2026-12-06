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
  return { nu, nv, pos, nrm, uv, thickness: o.thickness, openStart: o.openStart, openEnd: o.openEnd };
}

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
    uva: [number, number] = [0, 0],
    uvb: [number, number] = [0, 0],
    uvc: [number, number] = [0, 0],
  ) {
    _e1.subVectors(b, a);
    _e2.subVectors(c, a);
    _fn.crossVectors(_e1, _e2);
    if (_fn.lengthSq() < 1e-14) return;
    _avg.copy(na).add(nb).add(nc);
    const P = this.pos[mat]!;
    const N = this.nrm[mat]!;
    const U = this.uv[mat]!;
    const push = (p: THREE.Vector3, n: THREE.Vector3, t: [number, number]) => {
      P.push(p.x, p.y, p.z);
      N.push(n.x, n.y, n.z);
      U.push(t[0], t[1]);
    };
    if (_fn.dot(_avg) >= 0) {
      push(a, na, uva);
      push(b, nb, uvb);
      push(c, nc, uvc);
    } else {
      push(a, na, uva);
      push(c, nc, uvc);
      push(b, nb, uvb);
    }
  }

  /** 平らな面（断面の壁など）。法線は向きのヒント（外側）に合わせる */
  flatQuad(mat: number, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, outward: THREE.Vector3) {
    _e1.subVectors(b, a);
    _e2.subVectors(d, a);
    const n = new THREE.Vector3().crossVectors(_e1, _e2);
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

const vec = (arr: Float32Array, k: number) => new THREE.Vector3(arr[k * 3], arr[k * 3 + 1], arr[k * 3 + 2]);

/**
 * 網目を三角形（1 マスに 2 つ）ごとに持ち主（破片の番号）に分け、外の面・内の面・断面の壁を作る。
 * 三角形で分けるのは、割れ目が斜めにもぎざぎざに走り、マス目の階段に見えないようにするため。
 * owner[(j * nu + i) * 2 + k] が三角形 (i, j, k) の持ち主（k=0 は右下、k=1 は左上）。全部 0 なら割れていない形
 */
export function buildPieces(s: Surface, owner: Int32Array, pieceCount: number): TriBuckets[] {
  const { nu, nv, pos, nrm, uv, thickness: t } = s;
  const out = Array.from({ length: pieceCount }, () => new TriBuckets());
  const idx = (i: number, j: number) => j * (nu + 1) + i;
  const P = (i: number, j: number) => vec(pos, idx(i, j));
  const N = (i: number, j: number) => vec(nrm, idx(i, j));
  const UV = (i: number, j: number): [number, number] => [uv[idx(i, j) * 2]!, uv[idx(i, j) * 2 + 1]!];
  const inner = (p: THREE.Vector3, n: THREE.Vector3) => p.clone().addScaledVector(n, -t);
  /** 三角形の持ち主。網目の外は -1（開いた縁）か、閉じた縁なら自分と同じ扱い */
  const own = (i: number, j: number, k: number) => owner[(j * nu + (((i % nu) + nu) % nu)) * 2 + k]!;

  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a0 = P(i, j), a1 = P(i + 1, j), a2 = P(i + 1, j + 1), a3 = P(i, j + 1);
      const n0 = N(i, j), n1 = N(i + 1, j), n2 = N(i + 1, j + 1), n3 = N(i, j + 1);
      const u0 = UV(i, j), u1 = UV(i + 1, j), u2 = UV(i + 1, j + 1), u3 = UV(i, j + 1);
      const i0 = inner(a0, n0), i1 = inner(a1, n1), i2 = inner(a2, n2), i3 = inner(a3, n3);
      const m0 = n0.clone().negate(), m1 = n1.clone().negate(), m2 = n2.clone().negate(), m3 = n3.clone().negate();
      const o0 = own(i, j, 0);
      const o1 = own(i, j, 1);

      // 右下の三角形 (a0, a1, a2)
      {
        const b = out[o0]!;
        b.tri(MAT_GLAZE, a0, a1, a2, n0, n1, n2, u0, u1, u2);
        b.tri(MAT_INNER, i0, i1, i2, m0, m1, m2);
        const c = a0.clone().add(a1).add(a2).divideScalar(3);
        const wall = (p: THREE.Vector3, q: THREE.Vector3, np: THREE.Vector3, nq: THREE.Vector3) =>
          b.flatQuad(MAT_CLAY, p, q, inner(q, nq), inner(p, np), p.clone().add(q).multiplyScalar(0.5).sub(c));
        const below = j === 0 ? (s.openStart ? -1 : o0) : own(i, j - 1, 1);
        if (below !== o0) wall(a0, a1, n0, n1);
        if (own(i + 1, j, 1) !== o0) wall(a1, a2, n1, n2);
        if (o1 !== o0) wall(a2, a0, n2, n0);
      }
      // 左上の三角形 (a0, a2, a3)
      {
        const b = out[o1]!;
        b.tri(MAT_GLAZE, a0, a2, a3, n0, n2, n3, u0, u2, u3);
        b.tri(MAT_INNER, i0, i2, i3, m0, m2, m3);
        const c = a0.clone().add(a2).add(a3).divideScalar(3);
        const wall = (p: THREE.Vector3, q: THREE.Vector3, np: THREE.Vector3, nq: THREE.Vector3) =>
          b.flatQuad(MAT_CLAY, p, q, inner(q, nq), inner(p, np), p.clone().add(q).multiplyScalar(0.5).sub(c));
        const above = j === nv - 1 ? (s.openEnd ? -1 : o1) : own(i, j + 1, 0);
        if (above !== o1) wall(a2, a3, n2, n3);
        if (own(i - 1, j, 0) !== o1) wall(a3, a0, n3, n0);
        if (o0 !== o1) wall(a0, a2, n0, n2);
      }
    }
  }
  return out;
}

/** 網目の三角形の中心（割れ方を決めるため）。並びは buildPieces の owner と同じ */
export function cellCenters(s: Surface): THREE.Vector3[] {
  const { nu, nv, pos } = s;
  const centers: THREE.Vector3[] = [];
  const idx = (i: number, j: number) => j * (nu + 1) + i;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a0 = vec(pos, idx(i, j)), a1 = vec(pos, idx(i + 1, j)), a2 = vec(pos, idx(i + 1, j + 1)), a3 = vec(pos, idx(i, j + 1));
      centers.push(a0.clone().add(a1).add(a2).divideScalar(3));
      centers.push(a0.add(a2).add(a3).divideScalar(3));
    }
  }
  return centers;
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
