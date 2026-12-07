// 検品台の演出：急須が入ってくる・ろくろ台で回る・叩いて揺れる・指で持って傾けて注ぐ・奥の壁へ投げて割る・出荷で流れていく
import * as THREE from 'three';
import type { Kyusu } from '../core/kyusu';
import { buildKyusuModel, type KyusuModel } from './kyusu-mesh';
import { devPerf, whenIdle } from './perf';
import { ShardWorld, type ImpactEvent } from './shatter';
import { PED_H, WALL_Z, type Stage } from './stage';
import { Water } from './water';

const SPIN_SPEED = 1.55;

/** 指で持つときの動き */
const HOLD = {
  /** 持った瞬間に持ち上げる高さと、左へ寄せる位置（注いだ水が画面の中に落ちるよう） */
  lift: 0.58,
  holdX: -0.42,
  /** 動かせる範囲（注いだ水が画面の中に落ちるよう、右は狭い） */
  minX: -0.95,
  maxX: 0.05,
  minY: PED_H + 0.04,
  maxY: PED_H + 1.1,
  /** 注ぎ口の側（右）へ 1 動かすと何ラジアン傾くか。右へ押すと、位置は少しだけついていき、残りは傾きになる */
  tiltPerUnit: 1.45,
  pushFollow: 0.08,
  /** 反対（左）へ動かすと少しだけ後ろへ傾く */
  backTilt: 0.25,
  maxTilt: 1.3,
  /** 水が出始める傾きと、いちばん出る傾き（ラジアン。約 29° と 65°） */
  pourStart: 0.5,
  pourFull: 1.13,
};

const easeOutBack = (t: number) => {
  const c1 = 1.5;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const easeInCubic = (t: number) => t * t * t;

/** 急須を見分ける鍵（同じ急須なら同じ形） */
const modelKey = (k: Kyusu) => `${k.index}:${k.look.detailSeed}:${k.grade}:${k.rush ? 1 : 0}`;

interface Moving {
  model: KyusuModel;
  t: number;
  dur: number;
  /** showcase：大当たりの急須を台の上で持ち上げて回して見せる（そのあと出ていく） */
  kind: 'enter-slide' | 'enter-drop' | 'exit' | 'showcase';
  /** 出ていく動きの始まりの位置と傾き（持ち上げていた急須もそこから流す） */
  from?: THREE.Vector3;
  fromTilt?: number;
}

/** 壁に残る、投げつけた跡（土ぼこりの輪とひび）。しばらくすると薄れて消える */
class WallMarks {
  private tex: THREE.CanvasTexture;
  private geo = new THREE.PlaneGeometry(1, 1);
  private marks: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; age: number }[] = [];

  constructor(private scene: THREE.Scene) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d')!;
    // 土ぼこり（急須の色に染める）
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.pow(Math.random(), 0.7) * 100;
      const g = ctx.createRadialGradient(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 0, 128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 6 + Math.random() * 16);
      g.addColorStop(0, `rgba(255,255,255,${0.25 + Math.random() * 0.3})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
    // 当たったところの、壁のひび
    ctx.strokeStyle = 'rgba(10,6,4,0.85)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      let x = 128;
      let y = 128;
      let a = (i / 9) * Math.PI * 2 + Math.random() * 0.5;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const len = 30 + Math.random() * 70;
      for (let d = 0; d < len; d += 8) {
        a += (Math.random() - 0.5) * 0.7;
        x += Math.cos(a) * 8;
        y += Math.sin(a) * 8;
        ctx.lineTo(x, y);
        ctx.lineWidth = Math.max(0.6, 2.6 * (1 - d / len));
      }
      ctx.stroke();
    }
    const dent = ctx.createRadialGradient(128, 128, 0, 128, 128, 22);
    dent.addColorStop(0, 'rgba(8,5,3,0.9)');
    dent.addColorStop(1, 'rgba(8,5,3,0)');
    ctx.fillStyle = dent;
    ctx.fillRect(0, 0, 256, 256);
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
  }

  add(at: THREE.Vector3, size: number, color: number) {
    const mat = new THREE.MeshStandardMaterial({
      map: this.tex,
      color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.25),
      transparent: true,
      depthWrite: false,
      roughness: 1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.position.set(at.x, at.y, WALL_Z + 0.004);
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(size);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.marks.push({ mesh, mat, age: 0 });
    while (this.marks.length > 24) this.drop(this.marks.shift()!);
  }

  private drop(m: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }) {
    m.mesh.removeFromParent();
    m.mat.dispose();
  }

  update(dt: number) {
    for (const m of this.marks) {
      m.age += dt;
      m.mat.opacity = Math.max(0, 1 - Math.max(0, m.age - 12) / 6);
    }
    const gone = this.marks.filter((m) => m.mat.opacity <= 0);
    if (gone.length) {
      for (const m of gone) this.drop(m);
      this.marks = this.marks.filter((m) => m.mat.opacity > 0);
    }
  }

  clear() {
    for (const m of this.marks) this.drop(m);
    this.marks = [];
  }
}

/** 投げられて壁へ飛んでいく急須 */
interface Flight {
  model: KyusuModel;
  from: THREE.Vector3;
  to: THREE.Vector3;
  fromTilt: number;
  t: number;
  dur: number;
  tumble: number;
  arrive: () => void;
}

/**
 * 良いところ：見た目のきらめき（段階 1〜10）。段階が上がるほど、えげつなく派手にする（2026-12-07 オーナー指定）。
 * 1〜5：胴のまわりの光の粒が増え、白から金色へ。6：後光。7：回る光の筋と、立ちのぼる金の粉。
 * 8：虹色の粒・台を照らす光。9：天からの光の柱。10：すべてが最大で虹色に回る。
 * 画面全体の点滅はしない（光は「流れる・回る・ゆっくり脈打つ」で見せる。docs/design/README.md「色」）
 */
const AURA_MAX_PTS = 110;
const AURA_MAX_DUST = 90;
interface AuraStep {
  /** 胴のまわりの粒の数・大きさ・またたきの速さ・金色の強さ（0 = 白、1 = 金）・虹色の粒の割合 */
  n: number;
  size: number;
  speed: number;
  gold: number;
  rainbow: number;
  /** 後光の大きさ（0 = なし）・回る光の筋の強さ・立ちのぼる粉の数・光の柱の強さ・台を照らす光 */
  halo: number;
  rays: number;
  dust: number;
  pillar: number;
  light: number;
}
const AURA_STEPS: readonly AuraStep[] = [
  { n: 0, size: 0, speed: 0, gold: 0, rainbow: 0, halo: 0, rays: 0, dust: 0, pillar: 0, light: 0 },
  { n: 3, size: 0.11, speed: 2.4, gold: 0, rainbow: 0, halo: 0, rays: 0, dust: 0, pillar: 0, light: 0 },
  { n: 5, size: 0.12, speed: 2.6, gold: 0, rainbow: 0, halo: 0, rays: 0, dust: 0, pillar: 0, light: 0 },
  { n: 8, size: 0.13, speed: 2.8, gold: 0.15, rainbow: 0, halo: 0, rays: 0, dust: 0, pillar: 0, light: 0 },
  { n: 12, size: 0.15, speed: 3.2, gold: 0.4, rainbow: 0, halo: 0, rays: 0, dust: 0, pillar: 0, light: 0 },
  { n: 18, size: 0.17, speed: 3.6, gold: 0.7, rainbow: 0, halo: 0, rays: 0, dust: 0, pillar: 0, light: 0 },
  { n: 26, size: 0.19, speed: 4, gold: 0.9, rainbow: 0, halo: 0.6, rays: 0, dust: 0, pillar: 0, light: 0 },
  { n: 36, size: 0.21, speed: 4.4, gold: 1, rainbow: 0, halo: 0.85, rays: 0.5, dust: 24, pillar: 0, light: 0 },
  { n: 50, size: 0.23, speed: 4.8, gold: 1, rainbow: 0.3, halo: 1.05, rays: 0.8, dust: 44, pillar: 0, light: 1 },
  { n: 72, size: 0.25, speed: 5.3, gold: 1, rainbow: 0.5, halo: 1.3, rays: 1, dust: 66, pillar: 0.7, light: 1.8 },
  { n: 110, size: 0.28, speed: 6, gold: 1, rainbow: 0.8, halo: 1.7, rays: 1.35, dust: 90, pillar: 1.2, light: 2.8 },
];
export const auraStep = (level: number): AuraStep => AURA_STEPS[Math.max(0, Math.min(10, level))]!;
const _rainbow = new THREE.Color();

/** 丸くぼかした光の絵（粒・後光に使う） */
function glowTexture(cross: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.2, 'rgba(255,248,230,0.8)');
  g.addColorStop(1, 'rgba(255,240,210,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  if (cross) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(31, 4, 2, 56);
    ctx.fillRect(4, 31, 56, 2);
  }
  return new THREE.CanvasTexture(c);
}

/** 放射状の光の筋（後ろで回す） */
function raysTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.translate(128, 128);
  const n = 18;
  for (let i = 0; i < n; i++) {
    ctx.rotate((Math.PI * 2) / n);
    const g = ctx.createLinearGradient(0, 0, 0, -128);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-7 - (i % 3) * 3, -128);
    ctx.lineTo(7 + (i % 3) * 3, -128);
    ctx.closePath();
    ctx.fill();
  }
  return new THREE.CanvasTexture(c);
}

/** 縦に上ほど薄くなる帯（光の柱） */
function pillarTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(c);
}

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;

class Aura {
  /** 胴に貼りつく粒（急須と一緒に回る） */
  readonly points: THREE.Points;
  /** 後光・光の筋・粉・柱（急須と一緒に動くが、回らない） */
  readonly group = new THREE.Group();
  private base = new Float32Array(AURA_MAX_PTS * 3);
  private col = new Float32Array(AURA_MAX_PTS * 4);
  private phase = Array.from({ length: AURA_MAX_PTS }, () => Math.random() * Math.PI * 2);
  private material: THREE.PointsMaterial;
  private halo: THREE.Sprite;
  private rays: THREE.Sprite;
  private pillar: THREE.Mesh;
  private dust: THREE.Points;
  private dustPos = new Float32Array(AURA_MAX_DUST * 3);
  private dustCol = new Float32Array(AURA_MAX_DUST * 4);
  private dustSeed = Array.from({ length: AURA_MAX_DUST }, () => Math.random());
  private t = 0;
  private level = 0;
  private radius = 0.3;
  private height = 0.4;

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.base, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    this.material = new THREE.PointsMaterial({ size: 0.16, map: glowTexture(true), vertexColors: true, ...additive });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;

    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(false), color: 0xffd27a, opacity: 0.6, ...additive }));
    this.rays = new THREE.Sprite(new THREE.SpriteMaterial({ map: raysTexture(), color: 0xffe3a0, opacity: 0.5, ...additive }));
    // 後光と光の筋は急須のうしろに見せる（急須の胴に隠れるよう、深さは比べる）
    this.halo.renderOrder = this.rays.renderOrder = 1;
    const pm = new THREE.MeshBasicMaterial({ map: pillarTexture(), color: 0xfff0c0, opacity: 0.5, side: THREE.DoubleSide, ...additive });
    this.pillar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.25, 1, 24, 1, true), pm);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    dg.setAttribute('color', new THREE.BufferAttribute(this.dustCol, 4));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.07, map: glowTexture(false), vertexColors: true, ...additive }));
    this.dust.frustumCulled = false;
    this.group.add(this.halo, this.rays, this.pillar, this.dust);
  }

  place(model: KyusuModel, level: number) {
    const step = auraStep(level);
    this.level = level;
    this.radius = model.radius;
    this.height = model.height;
    const N = step.n;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + Math.random();
      const v = 0.15 + Math.random() * 0.8;
      // 上の段階は、胴から少し離れたところにも粒を散らす
      const out = 1.02 + (level >= 8 ? Math.random() * 0.35 : 0);
      this.base[i * 3] = Math.cos(a) * model.radius * out;
      this.base[i * 3 + 1] = v * model.height * (level >= 8 ? 1.3 : 1);
      this.base[i * 3 + 2] = Math.sin(a) * model.radius * out;
    }
    this.points.geometry.setDrawRange(0, N);
    this.points.geometry.attributes.position!.needsUpdate = true;
    this.material.size = step.size;
    model.spin.add(this.points);

    const R = model.radius;
    const cy = model.height * 0.5;
    this.halo.visible = step.halo > 0;
    this.halo.position.set(0, cy, -0.05);
    this.halo.scale.setScalar(R * 4.2 * step.halo);
    this.rays.visible = step.rays > 0;
    this.rays.position.set(0, cy, -0.1);
    this.rays.scale.setScalar(R * 6.5 * step.rays);
    this.pillar.visible = step.pillar > 0;
    this.pillar.scale.set(R * 1.5, 4, R * 1.5);
    this.pillar.position.set(0, 2 - 0.05, 0);
    this.dust.visible = step.dust > 0;
    this.dust.geometry.setDrawRange(0, step.dust);
    model.root.add(this.group);
  }

  remove() {
    this.points.removeFromParent();
    this.group.removeFromParent();
    this.level = 0;
  }

  update(dt: number) {
    this.t += dt;
    const lv = this.level;
    if (!lv) return;
    const step = auraStep(lv);
    const t = this.t;
    for (let i = 0; i < step.n; i++) {
      const s = Math.max(0, Math.sin(t * step.speed + this.phase[i]!));
      // 白（1, 0.97, 0.9）から金（1, 0.82, 0.38）へ。上の段階は粒の一部が虹色に回る
      let r = 1;
      let g = 0.97 - 0.15 * step.gold;
      let b = 0.9 - 0.52 * step.gold;
      if (step.rainbow > 0 && (i * 0.618) % 1 < step.rainbow) {
        const c = _rainbow.setHSL((t * 0.35 + i * 0.13) % 1, 0.85, 0.65);
        r = c.r;
        g = c.g;
        b = c.b;
      }
      this.col[i * 4] = r;
      this.col[i * 4 + 1] = g;
      this.col[i * 4 + 2] = b;
      this.col[i * 4 + 3] = Math.pow(s, lv >= 8 ? 4 : 6);
    }
    this.points.geometry.attributes.color!.needsUpdate = true;

    // 後光はゆっくり脈打つ（明滅はさせない）。光の筋は回り、上の段階は虹色に色が流れる
    const rainbowOn = lv >= 9;
    const hm = this.halo.material;
    hm.opacity = 0.45 + 0.15 * Math.sin(t * 1.6);
    if (rainbowOn) hm.color.setHSL((t * 0.12) % 1, 0.7, 0.7);
    const rm = this.rays.material;
    rm.rotation = t * (0.25 + 0.15 * step.rays);
    rm.opacity = 0.35 + 0.15 * Math.sin(t * 1.1);
    if (rainbowOn) rm.color.setHSL((t * 0.2 + 0.5) % 1, 0.8, 0.72);
    const pm = this.pillar.material as THREE.MeshBasicMaterial;
    pm.opacity = (0.32 + 0.08 * Math.sin(t * 1.3)) * step.pillar;
    if (lv >= 10) pm.color.setHSL((t * 0.1) % 1, 0.6, 0.8);

    // 立ちのぼる金の粉：台のまわりから上がって、上で消える
    const R = this.radius * 1.6;
    for (let i = 0; i < step.dust; i++) {
      const sd = this.dustSeed[i]!;
      const life = (t * (0.25 + sd * 0.3) + sd) % 1;
      const a = sd * 40 + t * 0.3;
      const rr = R * (0.5 + ((sd * 7) % 1) * 0.6);
      this.dustPos[i * 3] = Math.cos(a) * rr;
      this.dustPos[i * 3 + 1] = life * this.height * 3;
      this.dustPos[i * 3 + 2] = Math.sin(a) * rr;
      let r = 1;
      let g = 0.85;
      let b = 0.45;
      if (lv >= 9 && i % 2 === 0) {
        const c = _rainbow.setHSL((sd + t * 0.2) % 1, 0.8, 0.7);
        r = c.r;
        g = c.g;
        b = c.b;
      }
      this.dustCol[i * 4] = r;
      this.dustCol[i * 4 + 1] = g;
      this.dustCol[i * 4 + 2] = b;
      this.dustCol[i * 4 + 3] = Math.sin(life * Math.PI) * 0.9;
    }
    this.dust.geometry.attributes.position!.needsUpdate = true;
    this.dust.geometry.attributes.color!.needsUpdate = true;
  }
}

export interface SmashOptions {
  power: number;
  fast: boolean;
  /** 投げた向き：x は左右（-1〜1）、y は強さ（-1〜1。強いほど壁の高いところに当たる） */
  aim?: { x: number; y: number };
  /** 壁に当たった瞬間 */
  onHit?: () => void;
}

export class Bench {
  current: KyusuModel | null = null;
  private moving: Moving[] = [];
  private shards: ShardWorld;
  private marks: WallMarks;
  private flights: Flight[] = [];
  private aura = new Aura();
  /** 急須が台に乗った・離れたときの、見た目のきらめきの段階（0 = なし）。画面のふちの光と音のため */
  onAura: ((level: number) => void) | null = null;
  private wobble = 0;
  private lidRattle = 0;
  private water: Water;
  /** 指で持っている間：持った点と、持ち上げた位置 */
  private hold: { start: THREE.Vector3; base: THREE.Vector3 } | null = null;
  /** 離したあと、台へ戻っている途中 */
  private settling = false;
  /** 持っている急須の底の位置（傾ける前）と、その目標 */
  private holdPos = new THREE.Vector3();
  private holdTarget = new THREE.Vector3();
  private tilt = 0;
  private tiltTarget = 0;
  /** 2 本目の指で蓋の穴を押さえている */
  holePressed = false;
  /** 注いでいる量（0〜1）と、水の筋の乱れ（音のため）。毎フレーム呼ぶ */
  onPour: ((flow: number, rough: number) => void) | null = null;
  /** 持ち上げた急須を台に戻した */
  onPutDown: (() => void) | null = null;

  /** 大当たりを見せるときの金色の光 */
  private glow = new THREE.PointLight(0xffd88a, 0, 3, 1.6);
  private glowTarget = 0;

  constructor(private stage: Stage) {
    this.shards = new ShardWorld(stage.scene);
    this.marks = new WallMarks(stage.scene);
    this.water = new Water(stage.scene);
    stage.onQuality((q) => this.shards.setQuality(q));
    this.glow.position.set(0.3, PED_H + 0.9, 0.9);
    stage.scene.add(this.glow);
    stage.onUpdate((dt, realDt) => this.update(dt, realDt));
  }

  /** 雫が落ちた（音のため） */
  set onDrip(fn: ((size: number) => void) | null) {
    this.water.onDrip = fn;
  }

  get holding() {
    return !!this.hold;
  }

  /** 指で持つ。x・y は指を置いた画面の点 */
  grab(clientX: number, clientY: number): boolean {
    const model = this.current;
    if (!model) return false;
    const p = this.stage.pointerToWorld(clientX, clientY);
    if (!p) return false;
    // 入ってくる途中なら、その場から持つ
    if (!this.settling) this.holdPos.set(model.root.position.x, PED_H, 0);
    this.moving = this.moving.filter((m) => m.model !== model);
    const base = this.holdPos.clone();
    base.x = Math.min(base.x, HOLD.holdX);
    base.y = Math.max(base.y, PED_H) + HOLD.lift;
    this.hold = { start: p.clone(), base };
    this.holdTarget.copy(base);
    this.settling = false;
    this.wobble = 0;
    return true;
  }

  /** 持ったまま動かす。右（注ぎ口の側）へ押すと傾いて注げる */
  drag(clientX: number, clientY: number) {
    const h = this.hold;
    if (!h) return;
    const p = this.stage.pointerToWorld(clientX, clientY);
    if (!p) return;
    const dx = p.x - h.start.x;
    const dy = p.y - h.start.y;
    const push = Math.max(0, dx);
    this.tiltTarget = dx > 0 ? Math.min(HOLD.maxTilt, push * HOLD.tiltPerUnit) : Math.max(-0.2, dx * HOLD.backTilt);
    const x = h.base.x + Math.min(0, dx) + push * HOLD.pushFollow;
    this.holdTarget.set(
      THREE.MathUtils.clamp(x, HOLD.minX, HOLD.maxX),
      THREE.MathUtils.clamp(h.base.y + dy, HOLD.minY, HOLD.maxY),
      0,
    );
  }

  /** 離す：台に戻る */
  release() {
    if (!this.hold) return;
    this.hold = null;
    this.holePressed = false;
    this.settling = true;
    this.holdTarget.set(0, PED_H, 0);
    this.tiltTarget = 0;
  }

  /** 蓋の穴を押さえる・離す（持っているときだけ効く） */
  pressHole(on: boolean) {
    this.holePressed = on && !!this.current && (!!this.hold || this.settling);
  }

  /** 傾けて注げる状態か（穴を押さえる前の量で見る。案内を出すため） */
  get tiltPouring(): boolean {
    return !!this.hold && this.water.tiltFlow > 0.25;
  }

  /** 蓋の穴の位置（world）。持っていないときは null */
  holeWorld(out = new THREE.Vector3()): THREE.Vector3 | null {
    const cur = this.current;
    if (!cur || (!this.hold && !this.settling)) return null;
    cur.root.updateMatrixWorld(true);
    return cur.hole.getWorldPosition(out);
  }

  /** キーボードで注ぐ（押している間） */
  pourByKey(on: boolean) {
    const model = this.current;
    if (on && model && !this.hold) {
      if (!this.settling) this.holdPos.set(model.root.position.x, PED_H, 0);
      this.moving = this.moving.filter((m) => m.model !== model);
      const base = new THREE.Vector3(HOLD.holdX, PED_H + HOLD.lift, 0);
      this.hold = { start: new THREE.Vector3(), base };
      this.holdTarget.copy(base);
      this.tiltTarget = 0.95;
      this.settling = false;
    } else if (!on) this.release();
  }

  /** 持つ・戻るの状態をやめて、急須をまっすぐ台の上に置く */
  private dropHold(model: KyusuModel | null) {
    this.hold = null;
    this.holePressed = false;
    this.settling = false;
    this.tilt = this.tiltTarget = 0;
    if (model) model.root.rotation.z = 0;
  }

  set onImpact(fn: ((e: ImpactEvent) => void) | null) {
    this.shards.onImpact = fn;
  }

  /** 次の急須を台に乗せる。ms は入ってくる動きの長さ */
  /** 次に出す急須の形を、手の空いたときに先に作っておく（出すときに一瞬止まらないように） */
  private prepared: { key: string; model: KyusuModel } | null = null;

  prepare(k: Kyusu) {
    const key = modelKey(k);
    if (this.prepared?.key === key) return;
    whenIdle(() => {
      if (this.prepared?.key === key) return;
      this.disposePrepared();
      const t0 = performance.now();
      this.prepared = { key, model: buildKyusuModel(k) };
      devPerf('build', performance.now() - t0);
    });
  }

  private disposePrepared() {
    if (!this.prepared) return;
    this.prepared.model.disposeIntact();
    this.prepared.model.disposeMaterials();
    this.prepared = null;
  }

  present(k: Kyusu, ms: number, kind: 'slide' | 'drop' = 'slide') {
    let model: KyusuModel;
    if (this.prepared?.key === modelKey(k)) {
      model = this.prepared.model;
      this.prepared = null;
    } else {
      const t0 = performance.now();
      model = buildKyusuModel(k);
      devPerf('build-sync', performance.now() - t0);
    }
    model.root.position.set(kind === 'slide' ? -2.8 : 0, PED_H + (kind === 'drop' ? 1.4 : 0), 0);
    // 回り始めの向きは毎回変える（手がかりが見えるかどうかも運）
    model.spin.rotation.y = Math.random() * Math.PI * 2;
    this.stage.scene.add(model.root);
    this.dropHold(null);
    this.current = model;
    this.water.setModel(model);
    this.moving.push({ model, t: 0, dur: ms / 1000, kind: kind === 'slide' ? 'enter-slide' : 'enter-drop' });
    this.aura.remove();
    if (k.cues.sparkle > 0) this.aura.place(model, k.cues.sparkle);
    // 台を照らす光（上の段階のきらめき）
    this.glowTarget = auraStep(k.cues.sparkle).light;
    this.onAura?.(k.cues.sparkle);
    this.lidRattle = k.cues.lidTilt !== 0 ? 1 : 0;
    return model;
  }

  /** 出荷：手前（画面の下）へ滑らせて流す */
  /**
   * 出荷する。showcaseMs を渡すと、その間は台の上で持ち上げて回し、金色に照らして見せてから出ていく（大当たり）
   */
  ship(showcaseMs = 0) {
    const model = this.current;
    if (!model) return;
    this.current = null;
    this.water.setModel(null);
    this.clearAura();
    this.moving = this.moving.filter((m) => m.model !== model);
    const from = model.root.position.clone();
    const fromTilt = model.root.rotation.z;
    if (showcaseMs > 0) {
      this.moving.push({ model, t: 0, dur: showcaseMs / 1000, kind: 'showcase', from, fromTilt });
      this.glowTarget = 2.6;
    } else this.moving.push({ model, t: 0, dur: 0.2, kind: 'exit', from, fromTilt });
    this.dropHold(null);
  }

  /** 大当たりの見せ場を早めに切り上げる（画面を叩いて飛ばしたとき） */
  endShowcase() {
    for (const m of this.moving) if (m.kind === 'showcase') m.t = Math.max(m.t, m.dur - 0.25);
  }

  /** 割る：奥の壁へ投げつけ、当たった瞬間に割る。当たるまでの ms を返す */
  smash(o: SmashOptions): number {
    const model = this.current;
    if (!model) return 0;
    this.current = null;
    this.water.setModel(null);
    this.clearAura();
    this.moving = this.moving.filter((m) => m.model !== model);
    // 持っている途中・入ってくる途中なら、いまの位置から投げる
    this.hold = null;
    this.settling = false;
    this.holePressed = false;
    this.tilt = this.tiltTarget = 0;
    const from = model.root.position.clone();
    const aim = o.aim ?? { x: 0, y: 0 };
    const hitX = THREE.MathUtils.clamp(from.x * 0.5 + aim.x * 0.9, -1.15, 1.15);
    const hitY = THREE.MathUtils.clamp(1.0 + aim.y * 0.35 + (Math.random() - 0.5) * 0.1, 0.7, 1.5);
    const to = new THREE.Vector3(hitX, hitY - model.height * 0.5, WALL_Z + model.radius + 0.03);
    const dist = from.distanceTo(to);
    const dur = (o.fast ? 0.12 : 0.17) * THREE.MathUtils.clamp(dist / 1.7, 0.8, 1.3);
    this.flights.push({
      model,
      from,
      to,
      fromTilt: model.root.rotation.z,
      t: 0,
      dur,
      tumble: (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 4),
      arrive: () => {
        const impact = new THREE.Vector3(hitX, hitY, WALL_Z + 0.02);
        this.marks.add(impact, 0.32 + o.power * 0.14, model.kyusu.look.color);
        this.shards.shatter(model, { impact, dir: new THREE.Vector3(0, 0, 0.6), power: o.power, wallNormal: new THREE.Vector3(0, 0, 1) });
        o.onHit?.();
      },
    });
    return dur * 1000;
  }

  /** 叩いて音を聞く：少し揺れる */
  tap() {
    this.wobble = 1;
  }

  /** きらめきを消す（台から急須が離れた） */
  private clearAura() {
    this.aura.remove();
    this.glowTarget = 0;
    this.onAura?.(0);
  }

  /** 台を照らす光を一瞬強くする（響きの上の段階） */
  flare(amount: number) {
    this.glow.intensity = Math.max(this.glow.intensity, amount);
  }

  /** 新しい回の始まりに、破片と急須を片付ける */
  reset() {
    this.aura.remove();
    this.onAura?.(0);
    this.disposePrepared();
    this.glowTarget = 0;
    this.glow.intensity = 0;
    this.shards.clear();
    this.water.clear();
    this.marks.clear();
    this.dropHold(null);
    for (const f of this.flights) {
      f.model.root.removeFromParent();
      f.model.disposeIntact();
      f.model.disposeMaterials();
    }
    this.flights = [];
    for (const m of this.moving) {
      m.model.root.removeFromParent();
      m.model.disposeIntact();
      m.model.disposeMaterials();
    }
    this.moving = [];
    if (this.current) {
      this.current.root.removeFromParent();
      this.current.disposeIntact();
      this.current.disposeMaterials();
      this.current = null;
    }
  }

  private update(dt: number, realDt: number) {
    // 投げた急須（ヒットストップの前に当たるよう実時間で動かす）
    for (const f of this.flights) {
      f.t += realDt;
      const k = Math.min(1, f.t / f.dur);
      const r = f.model.root;
      r.position.lerpVectors(f.from, f.to, k);
      r.position.y += Math.sin(k * Math.PI) * 0.16;
      r.rotation.z = f.fromTilt * (1 - k) + f.tumble * 0.08 * f.t;
      r.rotation.x = -Math.abs(f.tumble) * f.t;
    }
    const arrived = this.flights.filter((f) => f.t >= f.dur);
    if (arrived.length) {
      this.flights = this.flights.filter((f) => f.t < f.dur);
      for (const f of arrived) f.arrive();
    }
    this.marks.update(dt);
    this.shards.update(dt);
    this.aura.update(realDt);
    // 光は消さずに強さ 0 で置いておく（光の数が変わると、すべての材質の作り直しで一瞬止まるため）
    this.glow.intensity += (this.glowTarget - this.glow.intensity) * (1 - Math.exp(-realDt * 6));

    for (const m of this.moving) {
      m.t += realDt;
      const k = Math.min(1, m.t / m.dur);
      const r = m.model.root;
      if (m.kind === 'enter-slide') {
        r.position.x = -2.8 * (1 - easeOutBack(k));
        r.position.y = PED_H;
      } else if (m.kind === 'enter-drop') {
        r.position.y = PED_H + 1.4 * (1 - easeInCubic(k));
      } else if (m.kind === 'showcase') {
        // 持ち上げて、速く回してから、ゆっくり回して見せる
        const from = m.from ?? new THREE.Vector3(0, PED_H, 0);
        const up = Math.min(1, m.t / 0.45);
        const e = 1 - Math.pow(1 - up, 3);
        r.position.set(from.x * (1 - e), THREE.MathUtils.lerp(from.y, PED_H + 0.22, e) + Math.sin(m.t * 2.4) * 0.015 * e, from.z * (1 - e));
        r.rotation.z = (m.fromTilt ?? 0) * (1 - e);
        m.model.spin.rotation.y += realDt * (1.2 + 9 * Math.exp(-m.t * 2.2));
      } else {
        const from = m.from ?? new THREE.Vector3(0, PED_H, 0);
        const e = easeInCubic(k);
        r.position.x = from.x * (1 - e * 0.5);
        r.position.y = THREE.MathUtils.lerp(from.y, PED_H - 0.1, e) + Math.sin(k * Math.PI) * 0.06;
        r.position.z = from.z + (2.9 - from.z) * e;
        r.rotation.z = (m.fromTilt ?? 0) * (1 - k);
      }
    }
    const finished = this.moving.filter((m) => m.t >= m.dur);
    this.moving = this.moving.filter((m) => m.t < m.dur);
    for (const m of finished) {
      if (m.kind === 'showcase') {
        // 見せ終わったら、いまの位置から出ていく
        this.glowTarget = 0;
        this.moving.push({ model: m.model, t: 0, dur: 0.24, kind: 'exit', from: m.model.root.position.clone(), fromTilt: 0 });
      } else if (m.kind === 'exit') {
        m.model.root.removeFromParent();
        m.model.disposeIntact();
        m.model.disposeMaterials();
      } else {
        m.model.root.position.set(0, PED_H, 0);
      }
    }

    const cur = this.current;
    let flow = 0;
    if (cur && (this.hold || this.settling)) {
      // 持っている：指についていき、傾ける。注ぎ口を右（画面の横）へ向ける
      this.holdPos.lerp(this.holdTarget, 1 - Math.exp(-realDt * 16));
      this.tilt += (this.tiltTarget - this.tilt) * (1 - Math.exp(-realDt * 12));
      const c = cur.height * 0.5;
      cur.root.rotation.z = -this.tilt;
      cur.root.position.set(this.holdPos.x - c * Math.sin(this.tilt), this.holdPos.y + c - c * Math.cos(this.tilt), 0);
      const turn = Math.PI * 2;
      const aim = Math.round(cur.spin.rotation.y / turn) * turn;
      cur.spin.rotation.y += (aim - cur.spin.rotation.y) * (1 - Math.exp(-realDt * 14));
      flow = THREE.MathUtils.smoothstep(this.tilt, HOLD.pourStart, HOLD.pourFull);
      if (this.settling && this.holdPos.distanceTo(this.holdTarget) < 0.004 && Math.abs(this.tilt) < 0.01) {
        this.settling = false;
        this.tilt = 0;
        cur.root.rotation.z = 0;
        cur.root.position.set(0, PED_H, 0);
        this.onPutDown?.();
      }
    }
    this.water.update(dt, flow, this.holePressed);
    this.onPour?.(this.water.flow, this.water.rough);
    if (cur) {
      if (!this.hold && !this.settling) cur.spin.rotation.y += SPIN_SPEED * realDt;
      // 叩いたときの揺れ
      if (this.wobble > 0.001) {
        this.wobble *= Math.exp(-realDt * 7);
        cur.spin.rotation.z = Math.sin(performance.now() / 22) * 0.05 * this.wobble;
      } else cur.spin.rotation.z = 0;
      // 蓋の合わせ不良：台に乗ったあと、カタカタ揺れる
      if (this.lidRattle > 0.01) {
        this.lidRattle *= Math.exp(-realDt * 1.6);
        cur.lid.rotation.x = Math.sin(performance.now() / 30) * 0.06 * this.lidRattle;
      }
    }
  }
}
