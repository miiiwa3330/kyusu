// 急須 1 個の 3D の形を、core の Kyusu（形の id・手がかり）と形の決まり（forms.ts）から組み立てる
import * as THREE from 'three';
import { isPorcelain, type Kyusu } from '../core/kyusu';
import { createRng } from '../core/rng';
import { FORMS, type FormSpec, type Section } from './forms';
import {
  MAT_INNER,
  MAT_GLAZE,
  MAT_RATTAN,
  buildIntact,
  plainUv,
  revolve,
  tube,
  type Surface,
} from './geometry';
import { devPerf } from './perf';
import { BODY_V0, PLAIN_UV, clayColor, makeKyusuTexture } from './texture';

// 蓋の空気穴：小さな暗い丸（全部の急須で同じ形・材質を使い回す）
const HOLE_GEO = new THREE.CircleGeometry(0.011, 14).rotateX(-Math.PI / 2);
const HOLE_MAT = new THREE.MeshBasicMaterial({ color: 0x0a0604 });

const BODY_ROWS = 16;
export const BODY_THICKNESS = 0.024;

export interface KyusuModel {
  kyusu: Kyusu;
  /** 置き台の上での位置（入ってくる・出ていく動き） */
  root: THREE.Group;
  /** ろくろ台の回転 */
  spin: THREE.Group;
  body: THREE.Mesh;
  lid: THREE.Group;
  /** 割れたとき、そのまま 1 個の破片になる部品（注ぎ口・取っ手・つまみ・足・帯） */
  rigid: THREE.Mesh[];
  bodySurface: Surface;
  lidSurface: Surface;
  lidMesh: THREE.Mesh;
  /** 蓋の空気穴（注ぎながら指で押さえる）。蓋と一緒に動く */
  hole: THREE.Object3D;
  materials: THREE.Material[];
  height: number;
  radius: number;
  /** 注ぎ口の中心線（spin の中の座標。根元 → 先）と太さ。水の出る位置と、雫が伝う道 */
  spout: { pts: THREE.Vector3[]; radii: number[] };
  /** 部品の形と材質を捨てる（割ったあと・出荷したあと） */
  disposeIntact(): void;
  disposeMaterials(): void;
}

/** 断面の凹凸の倍率（θ：注ぎ口の向きが 0、v：0 = 底, 1 = 口） */
function sectionFn(sec: Section | undefined): ((theta: number, v: number) => number) | null {
  if (!sec) return null;
  const smooth = (e0: number, e1: number, x: number) => {
    const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  if (sec.kind === 'lobes') {
    const twist = sec.twist ?? 0;
    return (theta, v) => {
      const f = Math.abs(Math.cos((sec.n * (theta - twist * v)) / 2));
      let fade = sec.fadeTop ? 1 - smooth(0.8, 1, v) : 1;
      if (sec.below !== undefined) fade *= 1 - smooth(sec.below - 0.1, sec.below, v);
      return 1 - sec.depth * (1 - Math.sqrt(f)) * fade;
    };
  }
  if (sec.kind === 'oval') {
    // 角の丸い長方形（超楕円）。注ぎ口の向き（x）が長い
    const p = sec.p ?? 2;
    return (theta) => 1 / Math.pow(Math.abs(Math.cos(theta)) ** p + Math.abs(Math.sin(theta) / sec.z) ** p, 1 / p);
  }
  if (sec.kind === 'bundle') {
    return (theta, v) => {
      const f = Math.abs(Math.cos((sec.n * theta) / 2));
      return 1 - sec.depth * (1 - Math.pow(f, 0.3)) * (1 - smooth(0.85, 1, v));
    };
  }
  // 多角形：注ぎ口の向き（θ = 0）に面の中央が来る。角の丸みは円と混ぜて作る
  const half = Math.PI / sec.n;
  const face = 1 - (1 - Math.cos(half)) * 0.4;
  const round = sec.round ?? 0;
  return (theta) => {
    const a = ((((theta + half) % (2 * half)) + 2 * half) % (2 * half)) - half;
    const poly = face / Math.cos(a);
    return poly * (1 - round) + face * (1 + (1 / Math.cos(half) - 1) * 0.5) * round;
  };
}

/** 網目の周の分割数。角や筋の谷が頂点に乗るよう、2n の倍数にする */
function sectionNu(sec: Section | undefined): number {
  if (!sec) return 44;
  if (sec.kind === 'oval') return 64;
  // ねじれた筋は頂点に乗らないので、細かめにする
  if (sec.kind === 'lobes' && sec.twist) return 72;
  const step = 2 * sec.n;
  return Math.min(96, step * Math.ceil(44 / step));
}

/** 断面の曲線を細かく取り、高さ v から半径を引けるようにする */
function sampleCurve(spec: FormSpec, width: number, height: number) {
  const H = spec.h * height;
  const curve = new THREE.SplineCurve(spec.pts.map(([v, r]) => new THREE.Vector2(r * width, v * H)));
  const dense = curve.getSpacedPoints(160).map((p) => [p.x, p.y] as [number, number]);
  const rAt = (v: number) => {
    const y = THREE.MathUtils.clamp(v, 0, 1) * H;
    for (let i = 1; i < dense.length; i++) {
      const [r1, y1] = dense[i]!;
      if (y1 >= y) {
        const [r0, y0] = dense[i - 1]!;
        return y1 > y0 ? r0 + ((r1 - r0) * (y - y0)) / (y1 - y0) : r1;
      }
    }
    return dense[dense.length - 1]![0];
  };
  return { H, dense, rAt };
}

/** 折れ線を、長さに沿って n 区間に等分し直す */
function resample(line: [number, number][], n: number): [number, number][] {
  const acc = [0];
  for (let i = 1; i < line.length; i++) acc.push(acc[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]));
  const total = acc[acc.length - 1]!;
  const out: [number, number][] = [];
  let k = 1;
  for (let s = 0; s <= n; s++) {
    const d = (s / n) * total;
    while (k < line.length - 1 && acc[k]! < d) k++;
    const t = acc[k]! > acc[k - 1]! ? (d - acc[k - 1]!) / (acc[k]! - acc[k - 1]!) : 0;
    const a = line[k - 1]!, b = line[k]!;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

export function makeMaterials(k: Kyusu): THREE.Material[] {
  const map = makeKyusuTexture(k);
  const gloss = k.look.gloss;
  const glaze =
    gloss > 0.8
      ? new THREE.MeshPhysicalMaterial({ map, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1 })
      : new THREE.MeshStandardMaterial({ map, roughness: 0.82 - gloss * 0.5, metalness: 0, envMapIntensity: 0.7 });
  const clay = new THREE.MeshStandardMaterial({ color: clayColor(k), roughness: 0.96, metalness: 0 });
  // 籐・金属の弦（名工の作は色を決めている）
  const hs = FORMS[k.look.form].handle;
  const metal = hs.kind === 'top' && hs.mat === 'metal';
  const rattan = new THREE.MeshStandardMaterial({
    color: (hs.kind === 'top' && hs.color) || 0x7b5833,
    roughness: metal ? 0.45 : 0.75,
    metalness: metal ? 0.7 : 0,
  });
  // 内側：釉のかからない本体の色（磁器は白）。割れた断面だけが明るい素地の色になる
  const inner = new THREE.MeshStandardMaterial({
    color: isPorcelain(k.kiln) ? 0xeeeae2 : k.look.color,
    roughness: 0.95,
  });
  (inner.color as THREE.Color).multiplyScalar(isPorcelain(k.kiln) ? 1 : 0.8);
  return [glaze, clay, rattan, inner];
}

const withGroup = (g: THREE.BufferGeometry, mat = MAT_GLAZE) => {
  const count = g.index ? g.index.count : g.getAttribute('position').count;
  g.clearGroups();
  g.addGroup(0, count, mat);
  return g;
};

/** three.js の基本形を、破片の山にまとめられる形（添字なし・無地の uv・材質 1 つ）にする */
const solid = (g: THREE.BufferGeometry, mat = MAT_GLAZE) => withGroup(plainUv(g.index ? g.toNonIndexed() : g, PLAIN_UV), mat);

/** 基本形をいくつか合わせて 1 つの形にする（つまみ・冠を 1 個の破片にするため） */
function merge(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
    const arrs = parts.map((g) => g.getAttribute(name).array as Float32Array);
    const buf = new Float32Array(arrs.reduce((a, b) => a + b.length, 0));
    let o = 0;
    for (const a of arrs) {
      buf.set(a, o);
      o += a.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(buf, size));
  }
  for (const g of gs) g.dispose();
  return out;
}

const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) =>
  new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz).translate(x, y, z);

/** つまみの形（蓋の上面の高さ top に置く） */
function knobGeometry(kind: FormSpec['knob']['kind'], s: number, top: number): THREE.BufferGeometry {
  switch (kind) {
    case 'ball':
      return new THREE.SphereGeometry(0.036 * s, 16, 12).translate(0, top + 0.028 * s, 0);
    case 'bead':
      return new THREE.SphereGeometry(0.025 * s, 14, 10).translate(0, top + 0.018 * s, 0);
    case 'button':
      return new THREE.CylinderGeometry(0.04 * s, 0.05 * s, 0.032 * s, 20).translate(0, top + 0.014 * s, 0);
    case 'flat':
      return new THREE.CylinderGeometry(0.058 * s, 0.05 * s, 0.022 * s, 22).translate(0, top + 0.01 * s, 0);
    case 'ring':
      return new THREE.TorusGeometry(0.032 * s, 0.011 * s, 8, 20).translate(0, top + 0.036 * s, 0);
    case 'bridge':
      // 橋のつまみ：蓋の上に渡した低い弓（注ぎ口と同じ向き）
      return new THREE.TorusGeometry(0.034 * s, 0.012 * s, 8, 14, Math.PI).translate(0, top - 0.004, 0);
    case 'tall': {
      // 宝珠：くびれのある背の高いつまみ
      const p = [
        [0.0001, 0], [0.03, 0], [0.026, 0.012], [0.016, 0.024], [0.024, 0.04], [0.022, 0.056], [0.012, 0.07], [0.0001, 0.078],
      ].map(([x, y]) => new THREE.Vector2(x! * s, y! * s));
      return new THREE.LatheGeometry(p, 16).translate(0, top - 0.002, 0);
    }
    case 'stem':
      // 瓜の蔕：少し傾いた短い茎
      return new THREE.CylinderGeometry(0.011 * s, 0.02 * s, 0.05 * s, 10).rotateZ(0.35).translate(-0.006, top + 0.02 * s, 0);
    case 'block':
      return new THREE.BoxGeometry(0.055 * s, 0.05 * s, 0.055 * s).translate(0, top + 0.022 * s, 0);
    case 'flower': {
      // 花びら 5 枚と花芯
      const parts = [ball(0.016 * s, 0, top + 0.028 * s, 0)];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        parts.push(ball(0.02 * s, Math.cos(a) * 0.022 * s, top + 0.014 * s, Math.sin(a) * 0.022 * s, 1, 0.7, 1));
      }
      return merge(parts);
    }
    case 'fruit':
      // 桃の実（先の尖り）と、寝かせた葉
      return merge([
        ball(0.032 * s, 0, top + 0.028 * s, 0, 1, 1.05, 1),
        new THREE.ConeGeometry(0.014 * s, 0.03 * s, 8).translate(0, top + 0.066 * s, 0),
        ball(0.03 * s, 0.035 * s, top + 0.01 * s, 0.01 * s, 1.4, 0.25, 0.6),
      ]);
    case 'knot': {
      // 布の結び目：真ん中の玉と、四方へ垂れる布の耳
      const parts = [ball(0.034 * s, 0, top + 0.03 * s, 0, 1, 0.9, 1)];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        parts.push(ball(0.03 * s, 0, 0, 0, 1.3, 0.45, 0.8).rotateY(-a).translate(Math.cos(a) * 0.04 * s, top + 0.012 * s, Math.sin(a) * 0.04 * s));
      }
      return merge(parts);
    }
    case 'loop':
      return new THREE.TorusGeometry(0.024 * s, 0.0085 * s, 8, 16).translate(0, top + 0.02 * s, 0);
    case 'beast':
      // うずくまる獣・龍：胴の塊、頭、巻いた尾
      return merge([
        ball(0.034 * s, 0, top + 0.02 * s, 0, 1.4, 0.75, 0.9),
        ball(0.02 * s, 0.04 * s, top + 0.04 * s, 0),
        new THREE.TorusGeometry(0.014 * s, 0.006 * s, 6, 12).translate(-0.045 * s, top + 0.03 * s, 0),
      ]);
  }
}

export function buildKyusuModel(k: Kyusu): KyusuModel {
  const spec = FORMS[k.look.form];
  const rng = createRng(k.look.detailSeed ^ 0x5bd1e995);
  const { H, dense, rAt } = sampleCurve(spec, k.look.width, k.look.height);
  /** 足の分だけ胴を持ち上げる */
  const lift = spec.feet?.h ?? 0;
  const Y = (v: number) => lift + v * H;

  const warpPhase = rng.range(0, Math.PI * 2);
  const warpAmt = k.cues.warp;
  const sec = sectionFn(spec.section);
  const shape = (theta: number, v: number) => {
    let m = sec ? sec(theta, v) : 1;
    if (warpAmt > 0) m *= 1 + warpAmt * Math.cos(2 * theta + warpPhase) * (0.25 + 0.75 * v);
    return m;
  };
  const shaped = sec || warpAmt > 0;
  /** 向き θ・高さ v の胴の表面までの距離 */
  const R = (theta: number, v: number) => rAt(v) * shape(theta, v);
  const nu = sectionNu(spec.section);

  // 截蓋：胴は cut の高さまで、そこから上が蓋
  const cut = spec.lid.kind === 'cut' ? (spec.lid.cut ?? 0.8) : 1;
  const cutY = cut * H;
  const wall = resample(
    dense.filter((p) => p[1] <= cutY + 1e-6).concat(cut < 1 ? [[rAt(cut), cutY]] : []),
    BODY_ROWS,
  );
  const r0 = wall[0]![0];
  const profile: [number, number][] = [[0, 0], [r0 * 0.35, 0], [r0 * 0.7, 0], ...wall].map(([r, y]) => [r, y + lift]);
  const mouth = wall[wall.length - 1]![0];
  const rMax = Math.max(...dense.map((p) => p[0]));

  const tm = performance.now();
  const materials = makeMaterials(k);
  devPerf('build-texture', performance.now() - tm);
  const tg = performance.now();
  const root = new THREE.Group();
  const spin = new THREE.Group();
  root.add(spin);
  const meshes: THREE.Mesh[] = [];
  const add = (geo: THREE.BufferGeometry, parent: THREE.Object3D = spin) => {
    const m = new THREE.Mesh(geo, materials);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    meshes.push(m);
    return m;
  };
  const rigid: THREE.Mesh[] = [];

  // 胴
  const bodySurface = revolve(profile, {
    nu,
    thickness: BODY_THICKNESS,
    openStart: false,
    openEnd: true,
    warp: shaped ? (theta, v) => shape(theta, v * cut) : undefined,
    uvV: (_j, y) => BODY_V0 + ((y - lift) / H) * (1 - BODY_V0),
  });
  const body = add(buildIntact(bodySurface));

  // 蓋（中心のまわりで傾けられるよう、蓋の中心を原点にする）
  const lid = new THREE.Group();
  spin.add(lid);
  const dome = spec.lid.dome ?? 0.045 + rng.range(0, 0.025);
  let lidSurface: Surface;
  /** 蓋の縁の半径（傾けたときの持ち上げに使う）と、上面の高さの式 */
  let lidR: number;
  let topR: number;
  let topY: (r: number) => number;
  let flangeR: number;
  const lidShape = shaped ? (theta: number) => shape(theta, 1) : undefined;
  if (spec.lid.kind === 'cut') {
    lid.position.y = Y(cut);
    // 胴の曲線の続き（cut から上）に、上面のふくらみを足す
    const rest = dense.filter((p) => p[1] > cutY).map(([r, y]) => [r, y - cutY] as [number, number]);
    const side = resample([[rAt(cut), 0], ...rest], 5);
    topR = side[side.length - 1]![0];
    const top0 = side[side.length - 1]![1];
    topY = (r) => top0 + dome * (1 - (r / topR) ** 2);
    const cap: [number, number][] = [];
    for (let s = 1; s <= 5; s++) {
      const r = topR * (1 - s / 5);
      cap.push([r, topY(r)]);
    }
    const lidProfile = [...side, ...cap];
    lidSurface = revolve(lidProfile, {
      nu,
      thickness: 0.016,
      openStart: true,
      openEnd: false,
      warp: lidShape ? (theta, v) => shape(theta, cut + (1 - cut) * Math.min(1, v * 1.2)) : undefined,
      uvV: (_j, y) => Math.min(1, BODY_V0 + ((y + cutY) / H) * (1 - BODY_V0)),
    });
    lidR = rAt(cut);
    flangeR = rAt(cut) * 0.9;
  } else {
    lid.position.y = Y(1);
    const over = spec.lid.kind === 'inset' ? -0.004 : (spec.lid.over ?? 0.02);
    lidR = mouth + over;
    topR = lidR;
    const L = spec.lid;
    // 段のある蓋：段の半径の内側を一段高く。円錐の蓋：中心へまっすぐ上がる
    const stepAt = (L.stepR ?? 0.7) * lidR;
    const stepH = (r: number) => (L.step ? L.step * THREE.MathUtils.clamp((stepAt + 0.008 - r) / 0.016, 0, 1) : 0);
    topY = L.cone
      ? (r) => 0.004 + L.cone! * (1 - r / lidR) + dome * 0.2 * (1 - (r / lidR) ** 2)
      : (r) => 0.004 + dome * (1 - (r / lidR) ** 2) + stepH(r);
    const lidProfile: [number, number][] = [];
    const steps = L.step || L.cone ? 16 : 6;
    for (let s = 0; s <= steps; s++) {
      const r = lidR * (1 - s / steps);
      lidProfile.push([r, topY(r)]);
    }
    // 段の縁は角を立てる（段の内と外に 1 点ずつ足す）
    if (L.step) {
      lidProfile.push([stepAt + 0.009, topY(stepAt + 0.009)], [stepAt - 0.009, topY(stepAt - 0.009)]);
      lidProfile.sort((a, b) => b[0] - a[0]);
    }
    lidSurface = revolve(lidProfile, {
      nu: shaped ? nu : 24,
      thickness: 0.016,
      openStart: true,
      openEnd: false,
      warp: lidShape ? (theta) => lidShape(theta) : undefined,
      uvV: () => PLAIN_UV[1],
    });
    flangeR = mouth * 0.93;
  }
  // 角のある口では、落とし込みを内側の面に合わせて細くする
  if (sec) {
    let m = Infinity;
    for (let i = 0; i < 64; i++) m = Math.min(m, sec((i / 64) * Math.PI * 2, 1));
    flangeR *= Math.min(1, m);
  }
  const lidMesh = add(buildIntact(lidSurface), lid);
  // 蓋の落とし込み（口の中に入る短い筒）。傾いたときに見える
  const flange = tube(
    [new THREE.Vector3(0, 0.006, 0), new THREE.Vector3(0, -0.035, 0)],
    [flangeR, flangeR],
    { radial: 24, mat: MAT_INNER, uv: PLAIN_UV, hollow: 0.012 },
  );
  add(flange.toGeometry(), lid);

  // つまみ
  const knob = add(solid(knobGeometry(spec.knob.kind, spec.knob.s ?? 1, topY(0))), lid);
  rigid.push(knob);
  // 空気穴：つまみの横、持ち上げたとき（注ぎ口が右）に手前に見える側
  const holeR = topR * 0.5;
  const hole = new THREE.Mesh(HOLE_GEO, HOLE_MAT);
  hole.position.set(-holeR * 0.55, topY(holeR) + 0.002, holeR * 0.83);
  lid.add(hole);

  // 蓋の合わせ不良：傾けて、低い側の縁が口に乗るよう持ち上げる
  if (k.cues.lidTilt !== 0) {
    const a = THREE.MathUtils.degToRad(k.cues.lidTilt);
    lid.rotation.z = a;
    lid.position.y += Math.abs(Math.sin(a)) * lidR * 0.85;
  }

  let spout: KyusuModel['spout'] = { pts: [], radii: [] };

  // 注ぎ口（+x 向き）。2 つに分けて作り、割れたら別々の破片になる
  {
    const sp = spec.spout;
    const L = (sp.len ?? 1) * k.look.spoutLength;
    const v = sp.v ?? (sp.kind === 'short' ? 0.5 : sp.kind === 'swan' ? 0.25 : 0.34);
    const rb = R(0, v);
    let rm = 0;
    for (let s = 0; s <= 20; s++) rm = Math.max(rm, R(0, s / 20));
    const P = (x: number, y: number) => new THREE.Vector3(x, y, 0);
    let ctrl: THREE.Vector3[];
    if (sp.kind === 'straight') {
      const a = P(rb - 0.07, Y(v));
      const d = P(rm + 0.25 * L, Y(sp.rise ?? 0.95) + 0.03 * L);
      ctrl = [a, a.clone().lerp(d, 1 / 3), a.clone().lerp(d, 2 / 3), d];
    } else if (sp.kind === 'short') {
      ctrl = [P(rb - 0.06, Y(v)), P(rb + 0.04 * L, Y(v) + 0.01), P(rb + 0.1 * L, Y(v) + 0.04 * L), P(rb + 0.15 * L, Y(v) + 0.1 * L)];
    } else if (sp.kind === 'swan') {
      ctrl = [P(rb - 0.07, Y(v)), P(rm + 0.24 * L, Y(v) - 0.02), P(rm + 0.02 * L, Y(0.95)), P(rm + 0.3 * L, Y(sp.rise ?? 1.05) + 0.04 * L)];
    } else {
      ctrl = [P(rb - 0.07, Y(v)), P(rm + 0.06 * L, Y(v + 0.06)), P(rm + 0.16 * L, Y(0.78)), P(rm + 0.27 * L, Y(sp.rise ?? 1) + 0.05 * L)];
    }
    const bez = new THREE.CubicBezierCurve3(ctrl[0]!, ctrl[1]!, ctrl[2]!, ctrl[3]!);
    const N = 12;
    const end = k.cues.chip ? 0.84 : 1;
    const pts = Array.from({ length: N }, (_, i) => bez.getPoint((i / (N - 1)) * end));
    const rs0 = sp.r0 ?? (sp.kind === 'short' ? 0.08 : 0.095);
    const rs1 = sp.r1 ?? (sp.kind === 'short' ? 0.042 : 0.036);
    const radii = pts.map((_, i) => THREE.MathUtils.lerp(rs0, rs1, Math.pow((i / (N - 1)) * end, 0.75)));
    const half = 6;
    const jag = k.cues.chip ? (kk: number) => 0.7 + 0.6 * Math.abs(Math.sin(kk * 2.3 + warpPhase)) : undefined;
    const a = tube(pts.slice(0, half + 1), radii.slice(0, half + 1), { radial: 14, mat: MAT_GLAZE, uv: PLAIN_UV, hollow: 0.014, capStart: true, capEnd: true });
    const b = tube(pts.slice(half), radii.slice(half), { radial: 14, mat: MAT_GLAZE, uv: PLAIN_UV, hollow: 0.014, capStart: true, jagEnd: jag });
    rigid.push(add(a.toGeometry()), add(b.toGeometry()));
    spout = { pts, radii };
  }

  // 取っ手
  const hs = spec.handle;
  /** 曲線に沿った管を 2 つに分けて足す（割れたら別々の破片になる） */
  const addTube = (pts: THREE.Vector3[], radii: number[], mat: number, roundEnd = false) => {
    const mid = Math.floor(pts.length / 2);
    const a = tube(pts.slice(0, mid + 1), radii.slice(0, mid + 1), { radial: 12, mat, uv: PLAIN_UV, capStart: true, capEnd: true });
    const b = tube(pts.slice(mid), radii.slice(mid), { radial: 12, mat, uv: PLAIN_UV, capStart: true, capEnd: !roundEnd, roundEnd });
    rigid.push(add(a.toGeometry()), add(b.toGeometry()));
  };
  if (hs.kind === 'side' && hs.tube) {
    // 日本の横手：中空でまっすぐな筒。先は開いていて、少し広がる
    const v = hs.v ?? 0.55;
    const rb = R(Math.PI / 2, v);
    const dir = new THREE.Vector3(-0.12, hs.rise ?? 0.45, 1).normalize();
    const base = new THREE.Vector3(0, Y(v), rb - 0.04);
    const len = hs.len ?? 0.32;
    const r = hs.r ?? 0.05;
    const N = 8;
    const pts = Array.from({ length: N }, (_, i) => base.clone().addScaledVector(dir, (i / (N - 1)) * len));
    const radii = pts.map((_, i) => r * (1.08 - 0.12 * (i / (N - 1)) + (i === N - 1 ? 0.1 : 0)));
    const half = 4;
    const a = tube(pts.slice(0, half + 1), radii.slice(0, half + 1), { radial: 14, mat: MAT_GLAZE, uv: PLAIN_UV, hollow: 0.011, capStart: true, capEnd: true });
    const b = tube(pts.slice(half), radii.slice(half), { radial: 14, mat: MAT_GLAZE, uv: PLAIN_UV, hollow: 0.011, capStart: true });
    rigid.push(add(a.toGeometry()), add(b.toGeometry()));
  } else if (hs.kind === 'side') {
    // 横手：注ぎ口と直角（+z）に、少し上・少し後ろへ伸びる棒
    const v = hs.v ?? 0.48;
    const rb = R(Math.PI / 2, v);
    const dir = new THREE.Vector3(-0.2, 0.16, 1).normalize();
    const base = new THREE.Vector3(0, Y(v), rb - 0.06);
    const len = hs.len ?? 0.46;
    const r = hs.r ?? 0.074;
    const pts = Array.from({ length: 8 }, (_, i) => base.clone().addScaledVector(dir, (i / 7) * len));
    const radii = pts.map((_, i) => r - 0.014 * (i / 7) + 0.006 * Math.sin((i / 7) * Math.PI));
    addTube(pts, radii, MAT_GLAZE, true);
  } else if (hs.kind === 'loop') {
    // 後手：注ぎ口の反対（-x）に輪
    const r = (v: number) => R(Math.PI, v) - 0.05;
    let rm = 0;
    for (let s = 0; s <= 20; s++) rm = Math.max(rm, R(Math.PI, s / 20));
    const z = hs.size ?? 1;
    const P = (x: number, v: number) => new THREE.Vector3(-x, Y(v), 0);
    let ctrl: THREE.Vector3[];
    let tension = 0.5;
    switch (hs.style ?? 'round') {
      case 'ear':
        ctrl = [P(r(0.82), 0.82), P(rm + 0.2 * z, 0.88), P(rm + 0.25 * z, 0.62), P(rm + 0.12 * z, 0.4), P(r(0.36), 0.34)];
        break;
      case 'angle':
        ctrl = [P(r(0.85), 0.85), P(rm + 0.06 * z, 0.92), P(rm + 0.26 * z, 0.88), P(rm + 0.13 * z, 0.4), P(r(0.2), 0.18)];
        tension = 0.15;
        break;
      case 'square':
        ctrl = [P(r(0.82), 0.82), P(rm + 0.22 * z, 0.86), P(rm + 0.24 * z, 0.32), P(r(0.26), 0.26)];
        tension = 0.1;
        break;
      case 'tall':
        ctrl = [P(r(0.9), 0.92), P(rm + 0.12 * z, 1.12), P(rm + 0.28 * z, 0.75), P(rm + 0.15 * z, 0.3), P(r(0.25), 0.22)];
        break;
      default:
        ctrl = [P(r(0.8), 0.8), P(rm + 0.1 * z, 0.88), P(rm + 0.27 * z, 0.58), P(rm + 0.16 * z, 0.24), P(r(0.24), 0.22)];
    }
    const curve = new THREE.CatmullRomCurve3(ctrl, false, 'catmullrom', tension);
    const pts = curve.getSpacedPoints(16);
    addTube(pts, pts.map(() => hs.r ?? 0.04), MAT_GLAZE);
  } else if (hs.kind === 'top') {
    // 上手：弓なりの持ち手（注ぎ口と直角の面）。籐か、焼き物（提梁）か、肩の耳に掛けた金属の弦
    const metal = hs.mat === 'metal';
    const r = R(Math.PI / 2, 0.9) - (metal ? -0.012 : 0.015);
    const h = hs.h ?? 0.34;
    const clay = hs.mat === 'clay';
    const offsets = hs.double ? [-0.022, 0.022] : [0];
    for (const dx of offsets) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(dx, Y(0.9), r),
        new THREE.Vector3(dx, Y(1) + h * 0.7, r * (metal ? 0.95 : 0.75)),
        new THREE.Vector3(dx * 0.6, Y(1) + h, 0),
        new THREE.Vector3(dx, Y(1) + h * 0.7, -r * (metal ? 0.95 : 0.75)),
        new THREE.Vector3(dx, Y(0.9), -r),
      ]);
      const pts = curve.getSpacedPoints(20);
      const r0 = hs.r ?? (clay ? 0.034 : 0.022);
      // 竹の持ち手：節のところを太く
      const nodes = hs.nodes ?? 0;
      const radii = pts.map((_, i) => {
        let k = 1;
        for (let n = 1; n <= nodes; n++) k += 0.35 * Math.exp(-(((i / 20 - n / (nodes + 1)) * 28) ** 2));
        return r0 * k;
      });
      addTube(pts, radii, clay ? MAT_GLAZE : MAT_RATTAN);
    }
    // 金属の弦・籐を掛ける耳（肩の小さな輪）
    if (!clay) {
      for (const z of [r, -r]) {
        const lug = new THREE.TorusGeometry(0.02, 0.008, 6, 12).translate(0, Y(0.9) + 0.008, z - Math.sign(z) * 0.012);
        rigid.push(add(solid(lug)));
      }
    }
  }

  // 口のまわりの花びらの冠（僧帽壺）：縁が花びらの山形になった、少し外へ開く薄い壁
  if (spec.crown) {
    const { n, h } = spec.crown;
    const segs = n * 10;
    const y0 = Y(1) - 0.02;
    const top = (th: number) => {
      // 面の中央で尖り、角で低い（花びらの先）
      const t = Math.abs(((((th / (Math.PI * 2)) * n + 0.5) % 1) + 1) % 1 - 0.5) * 2;
      return h * (0.3 + 0.7 * Math.pow(1 - t, 1.6));
    };
    const ring = (th: number, inner: boolean, up: boolean) => {
      const y = up ? top(th) : 0;
      const rr = R(th, 1) + 0.004 + y * 0.35 - (inner ? 0.012 : 0);
      return new THREE.Vector3(rr * Math.cos(th), y0 + y, rr * Math.sin(th));
    };
    // 花びら 1 枚ずつを別の形にする（割れたら花びらごとに飛ぶ）
    const per = segs / n;
    for (let k = 0; k < n; k++) {
      const pos: number[] = [];
      const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
        for (const p of [a, b, c, a, c, d]) pos.push(p.x, p.y, p.z);
      };
      for (let i = k * per - per / 2; i < k * per + per / 2; i++) {
        const t0 = (i / segs) * Math.PI * 2;
        const t1 = ((i + 1) / segs) * Math.PI * 2;
        quad(ring(t0, false, false), ring(t0, false, true), ring(t1, false, true), ring(t1, false, false));
        quad(ring(t1, true, false), ring(t1, true, true), ring(t0, true, true), ring(t0, true, false));
        quad(ring(t0, false, true), ring(t0, true, true), ring(t1, true, true), ring(t1, false, true));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
      g.computeVertexNormals();
      rigid.push(add(solid(g)));
    }
  }

  // 胴を巻く帯（弦紋・竹の節）。弧に分けて、割れたらばらばらに飛ぶ
  for (const bv of spec.bands ?? []) {
    const arcs = 4;
    for (let a = 0; a < arcs; a++) {
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 10; s++) {
        const th = ((a + s / 10) / arcs) * Math.PI * 2;
        const rr = R(th, bv * cut) + 0.004;
        pts.push(new THREE.Vector3(rr * Math.cos(th), Y(bv * cut), rr * Math.sin(th)));
      }
      const g = tube(pts, pts.map(() => 0.011), { radial: 8, mat: MAT_GLAZE, uv: PLAIN_UV });
      rigid.push(add(g.toGeometry()));
    }
  }

  // 足
  if (spec.feet) {
    const f = spec.feet;
    if (f.kind === 'ring') {
      const rr = r0 * 0.72;
      for (let a = 0; a < 3; a++) {
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= 10; s++) {
          const th = ((a + s / 10) / 3) * Math.PI * 2;
          pts.push(new THREE.Vector3(rr * Math.cos(th), f.h * 0.55, rr * Math.sin(th)));
        }
        const g = tube(pts, pts.map(() => f.h * 0.6), { radial: 8, mat: MAT_GLAZE, uv: PLAIN_UV });
        rigid.push(add(g.toGeometry()));
      }
    } else {
      const angles = f.kind === 'three' ? [Math.PI / 3, Math.PI, (5 * Math.PI) / 3] : [1, 3, 5, 7].map((i) => (i * Math.PI) / 4);
      for (const th of angles) {
        const rr = R(th, 0) * (f.kind === 'three' ? 0.72 : 0.82);
        const g =
          f.kind === 'three'
            ? new THREE.CylinderGeometry(f.h * 0.75, f.h * 0.45, f.h + 0.012, 12).translate(0, (f.h + 0.012) / 2, 0)
            : new THREE.BoxGeometry(0.07, f.h + 0.012, 0.07).rotateY(-th).translate(0, (f.h + 0.012) / 2, 0);
        g.translate(rr * Math.cos(th), 0, rr * Math.sin(th));
        rigid.push(add(solid(g)));
      }
    }
  }

  devPerf('build-geometry', performance.now() - tg);
  const disposeIntact = () => {
    for (const m of meshes) m.geometry.dispose();
  };
  const disposeMaterials = () => {
    for (const m of materials) {
      const map = (m as THREE.MeshStandardMaterial).map;
      if (map) map.dispose();
      m.dispose();
    }
  };

  // 蓋の落とし込みは割れたら消える（小さいので破片にしない）
  return {
    kyusu: k,
    root,
    spin,
    body,
    lid,
    rigid,
    bodySurface,
    lidSurface,
    lidMesh,
    hole,
    materials,
    height: lift + H,
    radius: rMax,
    spout,
    disposeIntact,
    disposeMaterials,
  };
}
