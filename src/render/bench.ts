// 検品台の演出：急須が入ってくる・ろくろ台で回る・叩いて揺れる・槌で割る・出荷で流れていく
import * as THREE from 'three';
import type { Kyusu } from '../core/kyusu';
import { buildKyusuModel, type KyusuModel } from './kyusu-mesh';
import { ShardWorld, type ImpactEvent } from './shatter';
import { PED_H, type Stage } from './stage';

const SPIN_SPEED = 1.55;

const easeOutBack = (t: number) => {
  const c1 = 1.5;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const easeInCubic = (t: number) => t * t * t;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

interface Moving {
  model: KyusuModel;
  t: number;
  dur: number;
  kind: 'enter-slide' | 'enter-drop' | 'exit';
}

/** 槌：柄の端を支点にして振り下ろす */
class Hammer {
  readonly group = new THREE.Group();
  private head: THREE.Group;
  private pivot = new THREE.Vector3(1.35, PED_H + 1.9, 1.4);
  private raised = new THREE.Vector3(0.25, 1, 0.2).normalize();
  private aim = new THREE.Vector3(-1, -1, -1).normalize();
  private length = 1.6;
  private t = 1;
  private swingDur = 0.06;
  private holdDur = 0.05;
  private backDur = 0.22;
  private visible = 0;

  constructor(scene: THREE.Scene) {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.65 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.32, metalness: 0.85 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, this.length, 12), wood);
    handle.rotation.x = Math.PI / 2;
    handle.position.z = this.length / 2;
    this.head = new THREE.Group();
    const headMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.34, 20), iron);
    headMesh.rotation.z = Math.PI / 2;
    this.head.add(headMesh);
    this.head.position.z = this.length;
    for (const m of [handle, headMesh]) m.castShadow = true;
    this.group.add(handle, this.head);
    this.group.visible = false;
    scene.add(this.group);
  }

  /** target（叩く点）に向けて振る。頭が当たるまでの秒数を返す */
  swing(target: THREE.Vector3, fast: boolean): number {
    this.aim.copy(target).sub(this.pivot).normalize();
    // 頭の先が叩く点にちょうど届くように長さを合わせる
    this.length = target.distanceTo(this.pivot) - 0.06;
    this.t = 0;
    this.swingDur = fast ? 0.035 : 0.06;
    this.backDur = fast ? 0.12 : 0.24;
    this.visible = 1;
    return this.swingDur;
  }

  update(dt: number) {
    if (!this.visible) return;
    this.t += dt;
    let k: number;
    if (this.t < this.swingDur) k = easeInCubic(this.t / this.swingDur);
    else if (this.t < this.swingDur + this.holdDur) k = 1;
    else if (this.t < this.swingDur + this.holdDur + this.backDur) k = 1 - easeOutCubic((this.t - this.swingDur - this.holdDur) / this.backDur);
    else {
      this.visible = 0;
      this.group.visible = false;
      return;
    }
    const dir = new THREE.Vector3().copy(this.raised).lerp(this.aim, k).normalize();
    this.group.visible = true;
    this.group.position.copy(this.pivot);
    this.group.lookAt(this.pivot.clone().add(dir));
    this.head.position.z = this.length;
    (this.group.children[0] as THREE.Mesh).scale.y = this.length / 1.6;
    (this.group.children[0] as THREE.Mesh).position.z = this.length / 2;
  }
}

/** 良い品の気配：急須のまわりの小さなきらめき */
class Sparkles {
  readonly points: THREE.Points;
  private base: Float32Array;
  private col: Float32Array;
  private phase: number[] = [];
  private t = 0;

  constructor() {
    const N = 7;
    this.base = new Float32Array(N * 3);
    this.col = new Float32Array(N * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.base, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.2, 'rgba(255,240,200,0.8)');
    g.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(31, 4, 2, 56);
    ctx.fillRect(4, 31, 56, 2);
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.16,
        map: new THREE.CanvasTexture(c),
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    for (let i = 0; i < N; i++) this.phase.push(Math.random() * Math.PI * 2);
  }

  place(model: KyusuModel) {
    const N = this.phase.length;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + Math.random();
      const v = 0.25 + Math.random() * 0.6;
      this.base[i * 3] = Math.cos(a) * model.radius * 1.02;
      this.base[i * 3 + 1] = v * model.height;
      this.base[i * 3 + 2] = Math.sin(a) * model.radius * 1.02;
    }
    this.points.geometry.attributes.position!.needsUpdate = true;
    model.spin.add(this.points);
  }

  update(dt: number) {
    this.t += dt;
    for (let i = 0; i < this.phase.length; i++) {
      const s = Math.max(0, Math.sin(this.t * 3.2 + this.phase[i]!));
      this.col[i * 4] = 1;
      this.col[i * 4 + 1] = 0.95;
      this.col[i * 4 + 2] = 0.8;
      this.col[i * 4 + 3] = Math.pow(s, 6);
    }
    this.points.geometry.attributes.color!.needsUpdate = true;
  }
}

export interface SmashOptions {
  power: number;
  fast: boolean;
  /** 槌が当たった瞬間 */
  onHit?: () => void;
}

export class Bench {
  current: KyusuModel | null = null;
  private moving: Moving[] = [];
  private shards: ShardWorld;
  private hammer: Hammer;
  private sparkles = new Sparkles();
  private wobble = 0;
  private lidRattle = 0;
  private pendingHits: { left: number; fn: () => void }[] = [];

  constructor(private stage: Stage) {
    this.shards = new ShardWorld(stage.scene);
    this.hammer = new Hammer(stage.scene);
    stage.onUpdate((dt, realDt) => this.update(dt, realDt));
  }

  set onImpact(fn: ((e: ImpactEvent) => void) | null) {
    this.shards.onImpact = fn;
  }

  /** 次の急須を台に乗せる。ms は入ってくる動きの長さ */
  present(k: Kyusu, ms: number, kind: 'slide' | 'drop' = 'slide') {
    const model = buildKyusuModel(k);
    model.root.position.set(kind === 'slide' ? -2.8 : 0, PED_H + (kind === 'drop' ? 1.4 : 0), 0);
    // 回り始めの向きは毎回変える（手がかりが見えるかどうかも運）
    model.spin.rotation.y = Math.random() * Math.PI * 2;
    this.stage.scene.add(model.root);
    this.current = model;
    this.moving.push({ model, t: 0, dur: ms / 1000, kind: kind === 'slide' ? 'enter-slide' : 'enter-drop' });
    if (k.cues.sparkle) this.sparkles.place(model);
    else this.sparkles.points.removeFromParent();
    this.lidRattle = k.cues.lidTilt !== 0 ? 1 : 0;
    return model;
  }

  /** 出荷：右へ流す */
  ship() {
    const model = this.current;
    if (!model) return;
    this.current = null;
    this.sparkles.points.removeFromParent();
    this.moving = this.moving.filter((m) => m.model !== model);
    this.moving.push({ model, t: 0, dur: 0.2, kind: 'exit' });
  }

  /** 割る：槌を振り、当たった瞬間に割る。当たるまでの ms を返す */
  smash(o: SmashOptions): number {
    const model = this.current;
    if (!model) return 0;
    this.current = null;
    this.sparkles.points.removeFromParent();
    this.moving = this.moving.filter((m) => m.model !== model);
    // 入ってくる途中なら、その場で台の上に置く
    model.root.position.set(0, PED_H, 0);
    model.root.updateMatrixWorld(true);
    const center = new THREE.Vector3(0, PED_H + model.height * 0.58, 0);
    const toHammer = new THREE.Vector3(0.55, 0, 0.8).normalize();
    const impact = center.clone().addScaledVector(toHammer, model.radius * 0.92);
    const delay = this.hammer.swing(impact, o.fast);
    this.pendingHits.push({
      left: delay,
      fn: () => {
        this.shards.shatter(model, { impact, dir: toHammer.clone().negate(), power: o.power });
        o.onHit?.();
      },
    });
    return delay * 1000;
  }

  /** 叩いて音を聞く：少し揺れる */
  tap() {
    this.wobble = 1;
  }

  /** 新しい回の始まりに、破片と急須を片付ける */
  reset() {
    this.shards.clear();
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
    // 槌の当たり（ヒットストップの前に起きるよう実時間で数える）
    for (const h of this.pendingHits) h.left -= realDt;
    const ready = this.pendingHits.filter((h) => h.left <= 0);
    this.pendingHits = this.pendingHits.filter((h) => h.left > 0);
    for (const h of ready) h.fn();

    this.hammer.update(realDt);
    this.shards.update(dt);
    this.sparkles.update(realDt);

    for (const m of this.moving) {
      m.t += realDt;
      const k = Math.min(1, m.t / m.dur);
      const r = m.model.root;
      if (m.kind === 'enter-slide') {
        r.position.x = -2.8 * (1 - easeOutBack(k));
        r.position.y = PED_H;
      } else if (m.kind === 'enter-drop') {
        r.position.y = PED_H + 1.4 * (1 - easeInCubic(k));
      } else {
        r.position.x = 3.2 * easeInCubic(k);
        r.position.y = PED_H + Math.sin(k * Math.PI) * 0.12;
      }
    }
    const finished = this.moving.filter((m) => m.t >= m.dur);
    this.moving = this.moving.filter((m) => m.t < m.dur);
    for (const m of finished) {
      if (m.kind === 'exit') {
        m.model.root.removeFromParent();
        m.model.disposeIntact();
        m.model.disposeMaterials();
      } else {
        m.model.root.position.set(0, PED_H, 0);
      }
    }

    const cur = this.current;
    if (cur) {
      cur.spin.rotation.y += SPIN_SPEED * realDt;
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
