// 注いだときの水：注ぎ口から出る水の筋・注ぎ終わりの雫・跳ね。
// 水切れ（雫が注ぎ口を伝って垂れるか）と、水の出方（筋がまっすぐ 1 本か）を見せるためのもの。
// 見た目の揺らぎには Math.random を使う。手がかりの強さは core の Kyusu（種から決まる）に従う
import * as THREE from 'three';
import type { Kyusu } from '../core/kyusu';
import type { KyusuModel } from './kyusu-mesh';
import { PED_H, PED_R } from './stage';

const GRAVITY = 18;
const MAX_PTS = 56;
const RADIAL = 6;
const MAX_DROPS = 24;
const MAX_SPLASH = 140;

const groundAt = (x: number, z: number) => (x * x + z * z < PED_R * PED_R ? PED_H : 0);

/** 水の筋 1 本ぶんの粒（出た順に並ぶ） */
class Stream {
  readonly pos: THREE.Vector3[] = [];
  readonly vel: THREE.Vector3[] = [];
  readonly rad: number[] = [];
  /** この粒の手前で筋が途切れている */
  readonly gap: boolean[] = [];
  readonly mesh: THREE.Mesh;
  private positions = new Float32Array(MAX_PTS * RADIAL * 3);
  private normals = new Float32Array(MAX_PTS * RADIAL * 3);
  private indices = new Uint16Array((MAX_PTS - 1) * RADIAL * 6);

  constructor(material: THREE.Material) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(new THREE.BufferAttribute(this.indices, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  emit(p: THREE.Vector3, v: THREE.Vector3, r: number, gap: boolean) {
    if (this.pos.length >= MAX_PTS) {
      this.pos.shift();
      this.vel.shift();
      this.rad.shift();
      this.gap.shift();
    }
    this.pos.push(p.clone());
    this.vel.push(v.clone());
    this.rad.push(r);
    this.gap.push(gap);
  }

  /** 粒を動かし、床に着いたものを消す。着いた位置を返す */
  step(dt: number, landed: THREE.Vector3[]) {
    for (let i = this.pos.length - 1; i >= 0; i--) {
      const v = this.vel[i]!;
      v.y -= GRAVITY * dt;
      const p = this.pos[i]!;
      p.addScaledVector(v, dt);
      if (p.y <= groundAt(p.x, p.z)) {
        landed.push(p.clone().setY(groundAt(p.x, p.z) + 0.005));
        this.pos.splice(i, 1);
        this.vel.splice(i, 1);
        this.rad.splice(i, 1);
        // 消えた粒の次は、筋が途切れたことにする
        if (i < this.gap.length - 1) this.gap[i + 1] = true;
        this.gap.splice(i, 1);
      }
    }
  }

  clear() {
    this.pos.length = this.vel.length = this.rad.length = this.gap.length = 0;
    this.mesh.geometry.setDrawRange(0, 0);
  }

  /** 粒をつないで細い管にする。tip は注ぎ口の先（筋を注ぎ口につなげる） */
  build(tip: THREE.Vector3 | null, tipRadius: number, src: Stream = this, scale = 1) {
    const pts = [...src.pos];
    const rad = src.rad.map((r) => r * scale);
    const gap = [...src.gap];
    if (tip && pts.length) {
      pts.push(tip);
      rad.push(tipRadius * scale);
      gap.push(false);
    }
    const n = Math.min(pts.length, MAX_PTS);
    const P = this.positions;
    const N = this.normals;
    const I = this.indices;
    const t = new THREE.Vector3();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const up = new THREE.Vector3(0, 0, 1);
    let idx = 0;
    for (let i = 0; i < n; i++) {
      const prev = pts[Math.max(0, i - 1)]!;
      const next = pts[Math.min(n - 1, i + 1)]!;
      t.copy(next).sub(prev);
      if (t.lengthSq() < 1e-10) t.set(0, -1, 0);
      t.normalize();
      a.crossVectors(t, up);
      if (a.lengthSq() < 1e-6) a.set(1, 0, 0);
      a.normalize();
      b.crossVectors(t, a).normalize();
      // 端と途切れ目は細くして、丸く閉じたように見せる
      const edge = i === 0 || gap[i] || (i + 1 < n && gap[i + 1]) ? 0.35 : 1;
      const r = rad[i]! * edge;
      for (let k = 0; k < RADIAL; k++) {
        const ang = (k / RADIAL) * Math.PI * 2;
        const cx = Math.cos(ang);
        const sy = Math.sin(ang);
        const o = (i * RADIAL + k) * 3;
        const nx = a.x * cx + b.x * sy;
        const ny = a.y * cx + b.y * sy;
        const nz = a.z * cx + b.z * sy;
        N[o] = nx;
        N[o + 1] = ny;
        N[o + 2] = nz;
        P[o] = pts[i]!.x + nx * r;
        P[o + 1] = pts[i]!.y + ny * r;
        P[o + 2] = pts[i]!.z + nz * r;
      }
      if (i > 0 && !gap[i]) {
        for (let k = 0; k < RADIAL; k++) {
          const k2 = (k + 1) % RADIAL;
          const p0 = (i - 1) * RADIAL + k;
          const p1 = (i - 1) * RADIAL + k2;
          const q0 = i * RADIAL + k;
          const q1 = i * RADIAL + k2;
          I[idx++] = p0;
          I[idx++] = q0;
          I[idx++] = p1;
          I[idx++] = p1;
          I[idx++] = q0;
          I[idx++] = q1;
        }
      }
    }
    const geo = this.mesh.geometry;
    geo.attributes.position!.needsUpdate = true;
    geo.attributes.normal!.needsUpdate = true;
    geo.index!.needsUpdate = true;
    geo.setDrawRange(0, idx);
  }
}

/** 注ぎ終わりの雫。注ぎ口の下側を伝い（attached）、離れたら落ちる */
interface Drop {
  /** 注ぎ口の中心線の上の位置（1 = 先、0 = 根元） */
  u: number;
  /** ここまで伝ったら離れる */
  uEnd: number;
  delay: number;
  attached: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  size: number;
}

const SPARK_N = 26;
const MAX_MIST = 70;
/**
 * 水の筋の良さ（段階 0〜10）ごとの見せ方（2026-12-07 オーナー指定で 10 段階・えげつなく）：
 * 筋の太さの倍率・金色の強さ（0 = 水の色、1 = 金）・筋を流れ落ちる光の粒の数・虹色に色が流れるか・
 * 跳ねが金色か・注ぎ口の先の光・筋のまわりに舞う金の霧の数・筋を包む光の衣（太さの倍率。0 = なし）
 */
interface FlowStep {
  width: number;
  gold: number;
  sparks: number;
  rainbow: boolean;
  splashGold: boolean;
  tip: number;
  mist: number;
  halo: number;
}
const FLOW_STEPS: readonly FlowStep[] = [
  { width: 1, gold: 0, sparks: 0, rainbow: false, splashGold: false, tip: 0, mist: 0, halo: 0 },
  { width: 0.9, gold: 0, sparks: 0, rainbow: false, splashGold: false, tip: 0, mist: 0, halo: 0 },
  { width: 0.82, gold: 0, sparks: 2, rainbow: false, splashGold: false, tip: 0, mist: 0, halo: 0 },
  { width: 0.76, gold: 0.1, sparks: 3, rainbow: false, splashGold: false, tip: 0, mist: 0, halo: 0 },
  { width: 0.7, gold: 0.3, sparks: 4, rainbow: false, splashGold: false, tip: 0, mist: 0, halo: 0 },
  { width: 0.65, gold: 0.55, sparks: 6, rainbow: false, splashGold: false, tip: 0, mist: 0, halo: 0 },
  { width: 0.6, gold: 0.8, sparks: 8, rainbow: false, splashGold: true, tip: 0, mist: 0, halo: 0 },
  { width: 0.56, gold: 1, sparks: 11, rainbow: false, splashGold: true, tip: 0.5, mist: 14, halo: 0 },
  { width: 0.52, gold: 1, sparks: 15, rainbow: true, splashGold: true, tip: 0.8, mist: 30, halo: 2.4 },
  { width: 0.5, gold: 1, sparks: 20, rainbow: true, splashGold: true, tip: 1.1, mist: 50, halo: 3 },
  { width: 0.48, gold: 1, sparks: 26, rainbow: true, splashGold: true, tip: 1.5, mist: 70, halo: 3.8 },
];
const flowLevel = (k: Kyusu | null | undefined) => Math.max(0, Math.min(10, k?.cues.flow ?? 0));
const flowStep = (k: Kyusu | null | undefined) => FLOW_STEPS[flowLevel(k)]!;
const _hue = new THREE.Color();

export interface PourEmit {
  /** 0〜1 の水の量 */
  flow: number;
}

export class Water {
  /** 雫が床・台に落ちた（音のため）。size は 0〜1 */
  onDrip: ((size: number) => void) | null = null;
  private material: THREE.MeshStandardMaterial;
  /** 段階ごとの筋の材質（0 はふつうの水） */
  private flowMaterials: THREE.MeshStandardMaterial[];
  private streams: Stream[];
  private drops: Drop[] = [];
  private dropMesh: THREE.InstancedMesh;
  private splash: THREE.Points;
  private splashPos = new Float32Array(MAX_SPLASH * 3);
  private splashVel = new Float32Array(MAX_SPLASH * 3);
  private splashLife = new Float32Array(MAX_SPLASH);
  private splashNext = 0;
  private sparks: THREE.Points;
  private sparkPos = new Float32Array(SPARK_N * 3);
  private sparkCol = new Float32Array(SPARK_N * 4);
  private sparkPhase = Array.from({ length: SPARK_N }, () => Math.random());
  /** 筋を包む光の衣（上の段階）・注ぎ口の先の光・舞う金の霧 */
  private halo: Stream;
  private haloMaterial: THREE.MeshBasicMaterial;
  private tipGlow: THREE.Sprite;
  private mist: THREE.Points;
  private mistPos = new Float32Array(MAX_MIST * 3);
  private mistVel = new Float32Array(MAX_MIST * 3);
  private mistCol = new Float32Array(MAX_MIST * 4);
  private mistLife = new Float32Array(MAX_MIST);
  private mistNext = 0;
  private model: KyusuModel | null = null;
  private kyusu: Kyusu | null = null;
  private t = 0;
  private wasFlowing = 0;
  /** ごぼごぼ途切れる：いま途切れているか、次に切り替わるまでの秒数 */
  private gate = true;
  private gateLeft = 0;
  private pouredFor = 0;
  /** 蓋の穴を押さえたときの水の出る割合（1 = ふつう、0 = 止まった） */
  private seal = 1;
  /** 傾きから決まる注ぐ量（穴を押さえる前）。案内を出すため */
  tiltFlow = 0;
  /** 粗さ（音のため）：いまの筋の乱れ */
  rough = 0;
  flow = 0;

  constructor(scene: THREE.Scene) {
    this.material = new THREE.MeshStandardMaterial({
      color: 0xe8f4ff,
      emissive: 0x1a2630,
      roughness: 0.04,
      metalness: 0.1,
      transparent: true,
      opacity: 0.7,
      envMapIntensity: 2.2,
      depthWrite: false,
    });
    this.flowMaterials = FLOW_STEPS.map((st, i) => {
      if (i === 0) return this.material;
      const m = this.material.clone();
      // 段階が上がるほど澄んで明るく、3 からは金色を混ぜ、7 からは自ら強く光る（8 からは虹色に流れる。update で色を回す）
      m.color.set(0xe8f4ff).lerp(new THREE.Color(0xffd27a), st.gold);
      m.emissive.set(0x26384a).lerp(new THREE.Color(0x5a4010), st.gold);
      if (i >= 7) m.emissive.set(0x9a6c1c);
      m.opacity = Math.min(0.95, 0.72 + 0.025 * i);
      return m;
    });
    this.streams = [new Stream(this.material), new Stream(this.material)];
    for (const s of this.streams) scene.add(s.mesh);

    const dropGeo = new THREE.SphereGeometry(1, 10, 8);
    this.dropMesh = new THREE.InstancedMesh(dropGeo, new THREE.MeshStandardMaterial({
      color: 0xe4f2ff,
      roughness: 0.03,
      metalness: 0.2,
      transparent: true,
      opacity: 0.8,
      envMapIntensity: 2.4,
    }), MAX_DROPS);
    this.dropMesh.count = 0;
    this.dropMesh.frustumCulled = false;
    scene.add(this.dropMesh);

    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.splashPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.splash = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfefff, size: 0.022, transparent: true, opacity: 0.85, depthWrite: false }));
    this.splash.frustumCulled = false;
    this.splashPos.fill(-10);
    scene.add(this.splash);

    // 名品の水の筋に走るきらめき
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,226,150,0.85)');
    g.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const kg = new THREE.BufferGeometry();
    kg.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
    kg.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 4).setUsage(THREE.DynamicDrawUsage));
    this.sparks = new THREE.Points(kg, new THREE.PointsMaterial({
      size: 0.2,
      map: new THREE.CanvasTexture(c),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    this.sparks.frustumCulled = false;
    scene.add(this.sparks);

    const glowTex = new THREE.CanvasTexture(c);
    this.haloMaterial = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
    this.halo = new Stream(this.haloMaterial);
    this.halo.mesh.renderOrder = 3;
    scene.add(this.halo.mesh);
    this.tipGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe0a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.tipGlow.visible = false;
    scene.add(this.tipGlow);
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(this.mistPos, 3).setUsage(THREE.DynamicDrawUsage));
    mg.setAttribute('color', new THREE.BufferAttribute(this.mistCol, 4).setUsage(THREE.DynamicDrawUsage));
    this.mist = new THREE.Points(mg, new THREE.PointsMaterial({ size: 0.06, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.mist.frustumCulled = false;
    scene.add(this.mist);
  }

  /** 台の上の急須が替わった。前の急須の雫は離れて落ちる */
  setModel(model: KyusuModel | null) {
    this.detachAll();
    this.model = model;
    this.kyusu = model?.kyusu ?? null;
    this.wasFlowing = 0;
    this.pouredFor = 0;
    const mat = this.flowMaterials[flowLevel(this.kyusu)]!;
    for (const s of this.streams) s.mesh.material = mat;
    // 6 から跳ねも金色
    (this.splash.material as THREE.PointsMaterial).color.set(flowStep(this.kyusu).splashGold ? 0xffd27a : 0xdfefff);
  }

  clear() {
    for (const s of this.streams) s.clear();
    this.drops = [];
    this.dropMesh.count = 0;
    this.splashLife.fill(0);
    this.splashPos.fill(-10);
    this.splash.geometry.attributes.position!.needsUpdate = true;
    this.sparkCol.fill(0);
    this.sparks.geometry.attributes.color!.needsUpdate = true;
    this.halo.clear();
    this.tipGlow.visible = false;
    this.mistLife.fill(0);
    this.mistCol.fill(0);
    this.mist.geometry.attributes.color!.needsUpdate = true;
    this.model = null;
    this.kyusu = null;
  }

  private detachAll() {
    for (const d of this.drops) {
      if (d.attached && d.delay <= 0) d.attached = false;
    }
    this.drops = this.drops.filter((d) => !d.attached);
  }

  /** 注ぎ口の中心線の u（0〜1）の位置と、その下側（spin の中の座標） */
  private spoutPoint(u: number, under: boolean, out: THREE.Vector3) {
    const sp = this.model!.spout;
    const n = sp.pts.length;
    const f = THREE.MathUtils.clamp(u, 0, 1) * (n - 1);
    const i = Math.min(n - 2, Math.floor(f));
    const k = f - i;
    out.copy(sp.pts[i]!).lerp(sp.pts[i + 1]!, k);
    if (under) {
      // 中心線に直角で、下を向いた側（注ぎ口は xy 面の中にある）
      const tx = sp.pts[i + 1]!.x - sp.pts[i]!.x;
      const ty = sp.pts[i + 1]!.y - sp.pts[i]!.y;
      const len = Math.hypot(tx, ty) || 1;
      let nx = ty / len;
      let ny = -tx / len;
      if (ny > 0) {
        nx = -nx;
        ny = -ny;
      }
      const r = THREE.MathUtils.lerp(sp.radii[i]!, sp.radii[i + 1]!, k);
      out.x += nx * r;
      out.y += ny * r;
    }
    return out;
  }

  /** 注ぎ終わった：水切れの悪さに応じて雫を作る */
  private startDrips() {
    const k = this.kyusu;
    if (!k || !this.model?.spout.pts.length) return;
    const drip = k.cues.drip;
    if (drip <= 0) return;
    if (drip < 0.3) {
      // 1 滴、先からぽとりと落ちるだけ（良い急須でもある）
      this.drops.push({ u: 1, uEnd: 1, delay: 0.12, attached: true, pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 0.018 });
      return;
    }
    // 注ぎ口の下側を伝って、根元のほうへ垂れていく
    const n = Math.round(2 + drip * 4);
    for (let i = 0; i < n; i++) {
      this.drops.push({
        u: 0.98,
        uEnd: 1 - (0.25 + Math.random() * 0.6) * drip,
        delay: 0.05 + i * (0.18 + Math.random() * 0.2),
        attached: true,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        size: 0.017 + Math.random() * 0.01 * drip,
      });
    }
  }

  /**
   * 上の段階の水の筋の飾り：虹色に流れる色・筋を包む光の衣・注ぎ口の先の光・筋のまわりに舞う金の霧。
   * 色は流れるだけで、明滅はさせない
   */
  private updateGlory(dt: number, tip: THREE.Vector3 | null) {
    const step = flowStep(this.kyusu);
    const lv = flowLevel(this.kyusu);
    const mat = this.flowMaterials[lv]!;
    if (step.rainbow) {
      const h = (this.t * (lv >= 10 ? 0.5 : 0.3)) % 1;
      mat.color.setHSL(h, 0.9, 0.62);
      mat.emissive.setHSL(h, 0.9, 0.25);
      this.haloMaterial.color.setHSL((h + 0.15) % 1, 0.9, 0.5);
    } else this.haloMaterial.color.set(0xffd27a);
    const pts = this.streams[0]!.pos;
    // 光の衣
    if (step.halo > 0 && pts.length > 2) this.halo.build(tip, this.streams[0]!.rad.at(-1) ?? 0.01, this.streams[0]!, step.halo);
    else this.halo.clear();
    this.haloMaterial.opacity = lv >= 10 ? 0.17 : 0.13;
    // 注ぎ口の先の光（ゆっくり脈打つ）
    this.tipGlow.visible = step.tip > 0 && !!tip;
    if (tip && step.tip > 0) {
      this.tipGlow.position.copy(tip);
      this.tipGlow.scale.setScalar(0.22 * step.tip * (1 + 0.12 * Math.sin(this.t * 5)));
      if (step.rainbow) this.tipGlow.material.color.setHSL((this.t * 0.4) % 1, 0.7, 0.75);
    }
    // 金の霧：筋の上から生まれ、ふわりと横へ広がりながらゆっくり落ちる
    if (step.mist > 0 && pts.length > 3) {
      const born = Math.min(6, Math.ceil(step.mist * dt * 2.2));
      for (let b = 0; b < born; b++) {
        const j = this.mistNext;
        this.mistNext = (this.mistNext + 1) % step.mist;
        const p = pts[Math.floor(Math.random() * pts.length)]!;
        this.mistPos[j * 3] = p.x;
        this.mistPos[j * 3 + 1] = p.y;
        this.mistPos[j * 3 + 2] = p.z;
        const a = Math.random() * Math.PI * 2;
        this.mistVel[j * 3] = Math.cos(a) * 0.18;
        this.mistVel[j * 3 + 1] = 0.05 + Math.random() * 0.1;
        this.mistVel[j * 3 + 2] = Math.sin(a) * 0.18;
        this.mistLife[j] = 0.8 + Math.random() * 0.6;
      }
    }
    for (let j = 0; j < MAX_MIST; j++) {
      if (this.mistLife[j]! <= 0) {
        this.mistCol[j * 4 + 3] = 0;
        continue;
      }
      this.mistLife[j]! -= dt;
      this.mistVel[j * 3 + 1]! -= 0.25 * dt;
      for (let ax = 0; ax < 3; ax++) this.mistPos[j * 3 + ax] = this.mistPos[j * 3 + ax]! + this.mistVel[j * 3 + ax]! * dt;
      if (step.rainbow && j % 2 === 0) {
        _hue.setHSL((this.t * 0.3 + j * 0.07) % 1, 0.8, 0.7);
        this.mistCol[j * 4] = _hue.r;
        this.mistCol[j * 4 + 1] = _hue.g;
        this.mistCol[j * 4 + 2] = _hue.b;
      } else {
        this.mistCol[j * 4] = 1;
        this.mistCol[j * 4 + 1] = 0.85;
        this.mistCol[j * 4 + 2] = 0.45;
      }
      this.mistCol[j * 4 + 3] = Math.min(1, this.mistLife[j]!) * 0.9;
    }
    this.mist.geometry.attributes.position!.needsUpdate = true;
    this.mist.geometry.attributes.color!.needsUpdate = true;
  }

  private spawnSplash(p: THREE.Vector3, count: number, power: number) {
    for (let i = 0; i < count; i++) {
      const j = this.splashNext;
      this.splashNext = (this.splashNext + 1) % MAX_SPLASH;
      this.splashPos[j * 3] = p.x;
      this.splashPos[j * 3 + 1] = p.y;
      this.splashPos[j * 3 + 2] = p.z;
      const a = Math.random() * Math.PI * 2;
      const s = (0.25 + Math.random() * 0.6) * power;
      this.splashVel[j * 3] = Math.cos(a) * s;
      this.splashVel[j * 3 + 1] = (0.6 + Math.random() * 0.9) * power;
      this.splashVel[j * 3 + 2] = Math.sin(a) * s;
      this.splashLife[j] = 0.25 + Math.random() * 0.2;
    }
  }

  /**
   * 毎フレーム。flow は 0〜1 の注ぐ量（急須の傾きから決まる）。
   * 急須の位置・向きは model.spin の行列から読む
   */
  update(dt: number, tiltFlow: number, holePressed = false) {
    this.t += dt;
    const model = this.model;
    const k = this.kyusu;
    // 蓋の穴を押さえると、良い急須はピタッと止まる。蓋の合わせが悪いと、すき間から空気が入って止まらない
    const leak = k?.cues.leak ?? 0;
    const leaking = holePressed && leak >= 0.3;
    const sealTarget = holePressed ? (leaking ? 0.25 + leak * 0.35 : 0) : 1;
    const tau = !holePressed ? 0.08 : leaking ? 0.12 : leak > 0 ? 0.5 : 0.035;
    if (dt > 0) this.seal += (sealTarget - this.seal) * (1 - Math.exp(-dt / tau));
    if (sealTarget === 0 && this.seal < 0.05) this.seal = 0;
    this.tiltFlow = tiltFlow;
    const flow = tiltFlow * this.seal;
    const _tip = new THREE.Vector3();
    const _prev = new THREE.Vector3();
    const dir = new THREE.Vector3();
    let tipWorld: THREE.Vector3 | null = null;
    let tipR = 0;
    this.rough = 0;
    this.flow = 0;

    if (model && k && model.spout.pts.length >= 2 && flow > 0.02) {
      model.root.updateMatrixWorld(true);
      const pts = model.spout.pts;
      _tip.copy(pts[pts.length - 1]!).applyMatrix4(model.spin.matrixWorld);
      _prev.copy(pts[pts.length - 2]!).applyMatrix4(model.spin.matrixWorld);
      dir.copy(_tip).sub(_prev).normalize();
      // 水が出るのは、注ぎ口の先が下を向き始めてから
      const c = k.cues;
      this.pouredFor += dt;
      let speed = 0.45 + 0.95 * flow;
      let r = (0.008 + 0.019 * flow) * flowStep(k).width;
      // 水切れの悪い急須は、少ない量のとき筋が注ぎ口の下へ巻き込む
      if (c.drip > 0.3 && flow < 0.4) {
        const cling = c.drip * (1 - flow / 0.4);
        speed *= 1 - 0.55 * cling;
        dir.lerp(new THREE.Vector3(0, -1, 0), 0.5 * cling).normalize();
      }
      const v = dir.clone().multiplyScalar(speed);
      // 乱れ
      // 漏れているときは、空気が入ってごぼごぼ途切れる
      const s = leaking ? Math.max(c.stream, leak * 0.8) : c.stream;
      const kind = leaking ? 'sputter' : c.streamKind;
      const side = new THREE.Vector3(0, 0, 1);
      const upv = new THREE.Vector3().crossVectors(side, dir).normalize();
      let gap = false;
      let emitFlow = flow;
      if (s > 0 && kind === 'twist') {
        const w = 42;
        // 正面から見て分かるよう、主に画面の中の向き（upv）に揺らす
        v.addScaledVector(upv, Math.sin(this.t * w) * s * 0.75 * speed);
        v.addScaledVector(side, Math.cos(this.t * w) * s * 0.2 * speed);
        r *= 1 + 0.35 * s * Math.sin(this.t * w * 0.5);
        this.rough = s * 0.5;
      } else if (s > 0 && kind === 'sputter') {
        this.gateLeft -= dt;
        if (this.gateLeft <= 0) {
          this.gate = !this.gate;
          this.gateLeft = this.gate ? 0.05 + Math.random() * (0.25 - s * 0.15) : 0.02 + Math.random() * 0.06 * (0.5 + s);
          if (!this.gate) this.spawnSplash(_tip, Math.round(3 + s * 5), 0.5);
        }
        if (!this.gate) {
          emitFlow = 0;
          gap = true;
        }
        r *= 0.85 + Math.random() * 0.4 * s;
        this.rough = s;
      } else if (s > 0) this.rough = s * 0.35;
      const main = this.streams[0]!;
      const split = s > 0 && kind === 'split';
      if (emitFlow > 0) {
        if (split) {
          // 二股：遠くへ飛ぶ筋と、手前に落ちる筋に分かれる（正面から見て 2 本に見える向き）
          const sub = this.streams[1]!;
          main.emit(_tip, v.clone().multiplyScalar(1 + 0.2 * s).addScaledVector(upv, s * 0.18 * speed).addScaledVector(side, s * 0.1 * speed), r * 0.75, main.pos.length === 0);
          sub.emit(_tip, v.clone().multiplyScalar(1 - 0.45 * s).addScaledVector(upv, -s * 0.3 * speed).addScaledVector(side, -s * 0.1 * speed), r * 0.6, sub.pos.length === 0);
        } else main.emit(_tip, v, r, gap || main.pos.length === 0);
      } else if (main.pos.length) main.gap[main.gap.length - 1] = true;
      tipWorld = emitFlow > 0 && !split ? _tip : null;
      tipR = r;
      this.flow = flow;
      this.wasFlowing = Math.max(this.wasFlowing, flow);
    } else {
      if (this.wasFlowing > 0.12 && this.pouredFor > 0.15) this.startDrips();
      this.wasFlowing = 0;
      this.pouredFor = 0;
    }

    // 粒を動かす・床に着いたら跳ねる
    const landed: THREE.Vector3[] = [];
    for (const s of this.streams) s.step(dt, landed);
    for (let i = 0; i < landed.length; i += 2) this.spawnSplash(landed[i]!, 1, 0.8);
    this.streams[0]!.build(tipWorld, tipR);
    this.streams[1]!.build(null, 0);
    this.updateGlory(dt, tipWorld);

    // 雫
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    let count = 0;
    if (model && this.drops.some((d) => d.attached)) model.root.updateMatrixWorld(true);
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]!;
      if (d.attached) {
        if (!model) {
          d.attached = false;
          continue;
        }
        d.delay -= dt;
        if (d.delay > 0) continue;
        // 注ぎ口の下側を、ゆっくり根元へ伝う
        const placed = d.pos.lengthSq() > 0;
        const prevPos = d.pos.clone();
        d.u = Math.max(d.uEnd, d.u - dt * 0.55);
        this.spoutPoint(d.u, true, d.pos).applyMatrix4(model.spin.matrixWorld);
        d.pos.y -= d.size * 0.6;
        if (!placed) prevPos.copy(d.pos);
        if (d.u <= d.uEnd + 1e-4) {
          d.attached = false;
          d.vel.copy(d.pos).sub(prevPos).divideScalar(Math.max(dt, 1e-3)).multiplyScalar(0.3);
        }
      } else {
        d.vel.y -= GRAVITY * dt;
        d.pos.addScaledVector(d.vel, dt);
        const g = groundAt(d.pos.x, d.pos.z);
        if (d.pos.y <= g) {
          d.pos.y = g;
          this.spawnSplash(d.pos, 4, 0.55);
          this.onDrip?.(Math.min(1, d.size / 0.027));
          this.drops.splice(i, 1);
          continue;
        }
      }
      if (count >= MAX_DROPS) continue;
      const stretch = d.attached ? 1.15 : 1 + Math.min(1.2, Math.abs(d.vel.y) * 0.25);
      sc.set(d.size, d.size * stretch, d.size);
      m.compose(d.pos, q, sc);
      this.dropMesh.setMatrixAt(count++, m);
    }
    this.dropMesh.count = count;
    this.dropMesh.instanceMatrix.needsUpdate = true;

    // 跳ね
    const sp = this.splashPos;
    for (let j = 0; j < MAX_SPLASH; j++) {
      if (this.splashLife[j]! <= 0) continue;
      this.splashLife[j]! -= dt;
      if (this.splashLife[j]! <= 0) {
        sp[j * 3 + 1] = -10;
        continue;
      }
      this.splashVel[j * 3 + 1]! -= GRAVITY * 0.6 * dt;
      sp[j * 3] = sp[j * 3]! + this.splashVel[j * 3]! * dt;
      sp[j * 3 + 1] = sp[j * 3 + 1]! + this.splashVel[j * 3 + 1]! * dt;
      sp[j * 3 + 2] = sp[j * 3 + 2]! + this.splashVel[j * 3 + 2]! * dt;
    }
    this.splash.geometry.attributes.position!.needsUpdate = true;

    // 良い筋のきらめき：筋の上を流れ落ちる（段階が上がるほど多く、金色に）
    const step = flowStep(k);
    const sparkOn = this.streams[0]!.pos.length > 3;
    const pts = this.streams[0]!.pos;
    for (let i = 0; i < SPARK_N; i++) {
      if (!sparkOn || i >= step.sparks) {
        this.sparkCol[i * 4 + 3] = 0;
        continue;
      }
      const ph = (this.sparkPhase[i]! + this.t * 0.9) % 1;
      const p = pts[Math.min(pts.length - 1, Math.floor((1 - ph) * pts.length))]!;
      this.sparkPos[i * 3] = p.x;
      this.sparkPos[i * 3 + 1] = p.y;
      this.sparkPos[i * 3 + 2] = p.z + 0.01;
      const tw = Math.max(0, Math.sin((this.t * 7 + i * 1.7) % (Math.PI * 2)));
      if (step.rainbow) {
        _hue.setHSL((this.t * 0.6 + i * 0.09) % 1, 0.85, 0.7);
        this.sparkCol[i * 4] = _hue.r;
        this.sparkCol[i * 4 + 1] = _hue.g;
        this.sparkCol[i * 4 + 2] = _hue.b;
      } else {
        this.sparkCol[i * 4] = 1;
        this.sparkCol[i * 4 + 1] = 1 - 0.1 * step.gold;
        this.sparkCol[i * 4 + 2] = 1 - 0.4 * step.gold;
      }
      this.sparkCol[i * 4 + 3] = Math.pow(tw, 3);
    }
    this.sparks.geometry.attributes.position!.needsUpdate = true;
    this.sparks.geometry.attributes.color!.needsUpdate = true;
  }
}
