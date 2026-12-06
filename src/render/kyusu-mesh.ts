// 急須 1 個の 3D の形を、core の Kyusu（産地・形・手がかり）から組み立てる
import * as THREE from 'three';
import { isPorcelain, type Kyusu, type ShapeId } from '../core/kyusu';
import { createRng } from '../core/rng';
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

/** 形ごとの断面（v: 0〜1 の高さ, r: 半径）と高さ */
const SHAPES: Record<ShapeId, { h: number; pts: [number, number][] }> = {
  maru: { h: 0.5, pts: [[0, 0.3], [0.06, 0.36], [0.2, 0.46], [0.42, 0.52], [0.64, 0.5], [0.82, 0.42], [0.95, 0.33], [1, 0.31]] },
  hira: { h: 0.38, pts: [[0, 0.34], [0.08, 0.42], [0.28, 0.53], [0.48, 0.56], [0.68, 0.52], [0.86, 0.42], [1, 0.32]] },
  tsutsu: { h: 0.6, pts: [[0, 0.36], [0.06, 0.39], [0.3, 0.41], [0.7, 0.41], [0.88, 0.39], [0.97, 0.34], [1, 0.32]] },
  nashi: { h: 0.55, pts: [[0, 0.28], [0.06, 0.33], [0.2, 0.45], [0.38, 0.49], [0.6, 0.42], [0.8, 0.3], [0.94, 0.23], [1, 0.22]] },
  // 石瓢：裾が広く、上へすぼまる台形
  sekihyo: { h: 0.5, pts: [[0, 0.47], [0.04, 0.52], [0.16, 0.51], [0.4, 0.44], [0.66, 0.35], [0.88, 0.27], [1, 0.25]] },
  // 西施：ふっくらと丸い胴
  seishi: { h: 0.46, pts: [[0, 0.3], [0.06, 0.39], [0.22, 0.5], [0.45, 0.54], [0.68, 0.5], [0.86, 0.4], [0.97, 0.3], [1, 0.29]] },
  // 掇球：大きな球を重ねたような、背の高い丸
  tekkyu: { h: 0.58, pts: [[0, 0.33], [0.08, 0.43], [0.3, 0.53], [0.5, 0.55], [0.72, 0.5], [0.9, 0.37], [1, 0.31]] },
  // 宝瓶：低く平たい。取っ手がない
  hohin: { h: 0.3, pts: [[0, 0.42], [0.1, 0.5], [0.32, 0.55], [0.56, 0.56], [0.8, 0.51], [0.95, 0.45], [1, 0.43]] },
};

// 蓋の空気穴：小さな暗い丸（全部の急須で同じ形・材質を使い回す）
const HOLE_GEO = new THREE.CircleGeometry(0.011, 14).rotateX(-Math.PI / 2);
const HOLE_MAT = new THREE.MeshBasicMaterial({ color: 0x0a0604 });

const BODY_ROWS = 16;
const BODY_NU = 44;
export const BODY_THICKNESS = 0.024;

export interface KyusuModel {
  kyusu: Kyusu;
  /** 置き台の上での位置（入ってくる・出ていく動き） */
  root: THREE.Group;
  /** ろくろ台の回転 */
  spin: THREE.Group;
  body: THREE.Mesh;
  lid: THREE.Group;
  /** 割れたとき、そのまま 1 個の破片になる部品（注ぎ口・取っ手・つまみ） */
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

function sampleProfile(shape: ShapeId, width: number, height: number) {
  const s = SHAPES[shape];
  const H = s.h * height;
  const curve = new THREE.SplineCurve(s.pts.map(([v, r]) => new THREE.Vector2(r * width, v * H)));
  const wall = curve.getSpacedPoints(BODY_ROWS).map((p) => [p.x, p.y] as [number, number]);
  const r0 = wall[0]![0];
  const profile: [number, number][] = [[0, 0], [r0 * 0.35, 0], [r0 * 0.7, 0], ...wall];
  const rAt = (v: number) => curve.getPoint(THREE.MathUtils.clamp(v, 0, 1)).x;
  const rMax = Math.max(...wall.map((p) => p[0]));
  return { profile, H, rAt, rMax, mouth: wall[wall.length - 1]![0] };
}

export function makeMaterials(k: Kyusu): THREE.Material[] {
  const map = makeKyusuTexture(k);
  const gloss = k.look.gloss;
  const glaze =
    gloss > 0.8
      ? new THREE.MeshPhysicalMaterial({ map, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1 })
      : new THREE.MeshStandardMaterial({ map, roughness: 0.82 - gloss * 0.5, metalness: 0, envMapIntensity: 0.7 });
  const clay = new THREE.MeshStandardMaterial({ color: clayColor(k), roughness: 0.96, metalness: 0 });
  const rattan = new THREE.MeshStandardMaterial({ color: 0x7b5833, roughness: 0.75 });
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

export function buildKyusuModel(k: Kyusu): KyusuModel {
  const rng = createRng(k.look.detailSeed ^ 0x5bd1e995);
  const { profile, H, rAt, rMax, mouth } = sampleProfile(k.look.shape, k.look.width, k.look.height);
  const warpPhase = rng.range(0, Math.PI * 2);
  const warpAmt = k.cues.warp;
  const warp = warpAmt > 0 ? (theta: number, v: number) => 1 + warpAmt * Math.cos(2 * theta + warpPhase) * (0.25 + 0.75 * v) : undefined;
  const warpAt = (theta: number, v: number) => (warp ? warp(theta, v) : 1);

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

  // 胴
  const bodySurface = revolve(profile, {
    nu: BODY_NU,
    thickness: BODY_THICKNESS,
    openStart: false,
    openEnd: true,
    warp,
    uvV: (_j, y) => BODY_V0 + (y / H) * (1 - BODY_V0),
  });
  const body = add(buildIntact(bodySurface));

  // 蓋（中心のまわりで傾けられるよう、蓋の中心を原点にする）
  const lidR = mouth * warpAt(0, 1) + 0.02;
  const dome = 0.045 + rng.range(0, 0.025);
  const lidProfile: [number, number][] = [];
  for (let s = 0; s <= 5; s++) {
    const r = lidR * (1 - s / 5);
    lidProfile.push([r, 0.004 + dome * (1 - (r / lidR) ** 2)]);
  }
  const lidSurface = revolve(lidProfile, {
    nu: 24,
    thickness: 0.016,
    openStart: true,
    openEnd: false,
    uvV: () => PLAIN_UV[1],
  });
  const lid = new THREE.Group();
  lid.position.y = H;
  spin.add(lid);
  const lidMesh = add(buildIntact(lidSurface), lid);
  // 蓋の落とし込み（口の中に入る短い筒）。傾いたときに見える
  const flange = tube(
    [new THREE.Vector3(0, 0.006, 0), new THREE.Vector3(0, -0.035, 0)],
    [mouth * 0.93, mouth * 0.93],
    { radial: 24, mat: MAT_INNER, uv: PLAIN_UV, hollow: 0.012 },
  );
  add(flange.toGeometry(), lid);

  // つまみ
  const knobTop = 0.004 + dome;
  let knobGeo: THREE.BufferGeometry;
  if (k.look.shape === 'tekkyu') knobGeo = new THREE.SphereGeometry(0.05, 16, 12).translate(0, knobTop + 0.04, 0);
  else if (k.look.knob === 'ball') knobGeo = new THREE.SphereGeometry(0.036, 16, 12).translate(0, knobTop + 0.028, 0);
  else if (k.look.knob === 'button') knobGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.032, 20).translate(0, knobTop + 0.014, 0);
  else knobGeo = new THREE.TorusGeometry(0.032, 0.011, 8, 20).translate(0, knobTop + 0.036, 0);
  // 破片の山にまとめる処理は添字なしの形を前提にするので、ここでそろえる
  const knob = add(withGroup(plainUv(knobGeo.toNonIndexed(), PLAIN_UV)), lid);
  // 空気穴：つまみの横、持ち上げたとき（注ぎ口が右）に手前に見える側
  const holeR = lidR * 0.5;
  const hole = new THREE.Mesh(HOLE_GEO, HOLE_MAT);
  hole.position.set(-holeR * 0.55, 0.004 + dome * (1 - (holeR / lidR) ** 2) + 0.002, holeR * 0.83);
  lid.add(hole);

  // 蓋の合わせ不良：傾けて、低い側の縁が口に乗るよう持ち上げる
  if (k.cues.lidTilt !== 0) {
    const a = THREE.MathUtils.degToRad(k.cues.lidTilt);
    lid.rotation.z = a;
    lid.position.y += Math.abs(Math.sin(a)) * lidR * 0.85;
  }

  const rigid: THREE.Mesh[] = [knob];
  let spout: KyusuModel['spout'] = { pts: [], radii: [] };

  // 注ぎ口（+x 向き）。2 つに分けて作り、割れたら別々の破片になる
  {
    const L = k.look.spoutLength;
    const vBase = 0.34;
    const rb = rAt(vBase) * warpAt(0, vBase);
    const bez = new THREE.CubicBezierCurve3(
      new THREE.Vector3(rb - 0.07, vBase * H, 0),
      new THREE.Vector3(rMax + 0.06 * L, (vBase + 0.06) * H, 0),
      new THREE.Vector3(rMax + 0.16 * L, 0.78 * H, 0),
      new THREE.Vector3(rMax + 0.27 * L, H + 0.05 * L, 0),
    );
    const N = 12;
    const end = k.cues.chip ? 0.84 : 1;
    const pts = Array.from({ length: N }, (_, i) => bez.getPoint((i / (N - 1)) * end));
    const radii = pts.map((_, i) => THREE.MathUtils.lerp(0.095, 0.036, Math.pow((i / (N - 1)) * end, 0.75)));
    const half = 6;
    const jag = k.cues.chip ? (kk: number) => 0.7 + 0.6 * Math.abs(Math.sin(kk * 2.3 + warpPhase)) : undefined;
    const a = tube(pts.slice(0, half + 1), radii.slice(0, half + 1), { radial: 14, mat: MAT_GLAZE, uv: PLAIN_UV, hollow: 0.014, capStart: true, capEnd: true });
    const b = tube(pts.slice(half), radii.slice(half), { radial: 14, mat: MAT_GLAZE, uv: PLAIN_UV, hollow: 0.014, capStart: true, jagEnd: jag });
    rigid.push(add(a.toGeometry()), add(b.toGeometry()));
    spout = { pts, radii };
  }

  // 取っ手
  const handle = k.look.handle;
  if (handle === 'side') {
    // 横手：注ぎ口と直角（+z）に、少し上・少し後ろへ伸びる棒
    const v = 0.48;
    const rb = rAt(v) * warpAt(Math.PI / 2, v);
    const dir = new THREE.Vector3(-0.2, 0.16, 1).normalize();
    const base = new THREE.Vector3(0, v * H, rb - 0.06);
    const pts = Array.from({ length: 8 }, (_, i) => base.clone().addScaledVector(dir, (i / 7) * 0.46));
    const radii = pts.map((_, i) => 0.074 - 0.014 * (i / 7) + 0.006 * Math.sin((i / 7) * Math.PI));
    const a = tube(pts.slice(0, 4), radii.slice(0, 4), { radial: 14, mat: MAT_GLAZE, uv: PLAIN_UV, capStart: true, capEnd: true });
    const b = tube(pts.slice(3), radii.slice(3), { radial: 14, mat: MAT_GLAZE, uv: PLAIN_UV, capStart: true, roundEnd: true });
    rigid.push(add(a.toGeometry()), add(b.toGeometry()));
  } else if (handle === 'back') {
    // 後手：注ぎ口の反対（-x）に輪
    const r = (v: number) => rAt(v) * warpAt(Math.PI, v);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-(r(0.8) - 0.05), 0.8 * H, 0),
      new THREE.Vector3(-(rMax + 0.1), 0.88 * H, 0),
      new THREE.Vector3(-(rMax + 0.27), 0.58 * H, 0),
      new THREE.Vector3(-(rMax + 0.16), 0.24 * H, 0),
      new THREE.Vector3(-(r(0.24) - 0.05), 0.22 * H, 0),
    ]);
    const pts = curve.getSpacedPoints(14);
    const radii = pts.map(() => 0.04);
    const a = tube(pts.slice(0, 8), radii.slice(0, 8), { radial: 12, mat: MAT_GLAZE, uv: PLAIN_UV, capStart: true, capEnd: true });
    const b = tube(pts.slice(7), radii.slice(7), { radial: 12, mat: MAT_GLAZE, uv: PLAIN_UV, capStart: true, capEnd: true });
    rigid.push(add(a.toGeometry()), add(b.toGeometry()));
  } else if (handle === 'top') {
    // 上手：籐の弓なりの持ち手（注ぎ口と直角の面）
    const r = rAt(0.9) - 0.015;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.9 * H, r),
      new THREE.Vector3(0, H + 0.24, r * 0.75),
      new THREE.Vector3(0, H + 0.34, 0),
      new THREE.Vector3(0, H + 0.24, -r * 0.75),
      new THREE.Vector3(0, 0.9 * H, -r),
    ]);
    const pts = curve.getSpacedPoints(20);
    const radii = pts.map(() => 0.022);
    const a = tube(pts.slice(0, 11), radii.slice(0, 11), { radial: 10, mat: MAT_RATTAN, uv: PLAIN_UV, capStart: true, capEnd: true });
    const b = tube(pts.slice(10), radii.slice(10), { radial: 10, mat: MAT_RATTAN, uv: PLAIN_UV, capStart: true, capEnd: true });
    rigid.push(add(a.toGeometry()), add(b.toGeometry()));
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
    height: H,
    radius: rMax,
    spout,
    disposeIntact,
    disposeMaterials,
  };
}

