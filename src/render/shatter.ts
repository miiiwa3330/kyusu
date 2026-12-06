// 割れる：網目を叩いた場所の近くほど細かく分け、破片を飛ばし、床と検品台に当てて止め、止まったら山にまとめる
import * as THREE from 'three';
import { MAT_COUNT, TriBuckets, buildShards, pickSeeds, type Surface } from './geometry';
import type { KyusuModel } from './kyusu-mesh';
import { devPerf } from './perf';
import { PED_H, PED_R, WALL_Z } from './stage';

const GRAVITY = 21;
const RESTITUTION = 0.32;
const FRICTION = 0.5;
const SUBSTEPS = 2;
/** 置き台の天板に乗った破片を外へ滑らせる力（次の急須の邪魔にならないように） */
const SWEEP = 7;
/** 山として残す割れた急須の数（古いものから消す）。描画が重い端末では減らす */
const MAX_PILES_BY_QUALITY = [12, 22, 34] as const;

export interface Shard {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  ang: THREE.Vector3;
  support: THREE.Vector3[];
  invI: number;
  size: number;
  sleeping: boolean;
  rest: number;
  age: number;
}

interface Breakage {
  shards: Shard[];
  materials: THREE.Material[];
  age: number;
  disposeMaterials: () => void;
}

interface Pile {
  mesh: THREE.Mesh;
  disposeMaterials: () => void;
}

export interface ImpactEvent {
  speed: number;
  size: number;
  x: number;
}

/** 当たりを調べる向き（軸の 6 つと斜めの 8 つ） */
const SUPPORT_DIRS: readonly [number, number, number][] = (() => {
  const d: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const k = 1 / Math.sqrt(3);
  for (const x of [-k, k]) for (const y of [-k, k]) for (const z of [-k, k]) d.push([x, y, z]);
  return d;
})();

/**
 * 形の頂点から、いろいろな向きでいちばん外にある点を拾う（床と壁との当たりに使う）。
 * 頂点の配列を直接読む（割るたびに破片 20〜30 個 × 数千の頂点を調べるため）
 */
function supportPoints(g: THREE.BufferGeometry): THREE.Vector3[] {
  const arr = (g.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
  const D = SUPPORT_DIRS.length;
  const best = new Float64Array(D).fill(-Infinity);
  const bi = new Int32Array(D);
  for (let i = 0; i < arr.length; i += 3) {
    const x = arr[i]!, y = arr[i + 1]!, z = arr[i + 2]!;
    for (let d = 0; d < D; d++) {
      const v = SUPPORT_DIRS[d]!;
      const s = x * v[0] + y * v[1] + z * v[2];
      if (s > best[d]!) {
        best[d] = s;
        bi[d] = i;
      }
    }
  }
  const out: THREE.Vector3[] = [];
  for (let d = 0; d < D; d++) {
    const p = new THREE.Vector3(arr[bi[d]!], arr[bi[d]! + 1], arr[bi[d]! + 2]);
    if (!out.some((q) => q.distanceToSquared(p) < 1e-6)) out.push(p);
  }
  return out;
}

const floorAt = (x: number, z: number) => (x * x + z * z < PED_R * PED_R ? PED_H : 0);

const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _r = new THREE.Vector3();
const _vr = new THREE.Vector3();
const _t = new THREE.Vector3();
const _rxn = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** 割れた欠片（小さな粒）と土ぼこり */
class Debris {
  private mesh: THREE.InstancedMesh;
  private pos: THREE.Vector3[] = [];
  private vel: THREE.Vector3[] = [];
  private rot: THREE.Euler[] = [];
  private spin: THREE.Vector3[] = [];
  private alive: boolean[] = [];
  private cursor = 0;
  private dummy = new THREE.Object3D();
  private readonly N = 420;

  private dust: THREE.Points;
  private dustPos: Float32Array;
  private dustCol: Float32Array;
  private dustVel: THREE.Vector3[] = [];
  private dustLife: number[] = [];
  private dustCursor = 0;
  private dustWasAlive = false;
  private readonly D = 160;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.TetrahedronGeometry(0.014, 0);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.N);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = false;
    this.mesh.frustumCulled = false;
    const black = new THREE.Color(0);
    for (let i = 0; i < this.N; i++) {
      this.pos.push(new THREE.Vector3(0, -10, 0));
      this.vel.push(new THREE.Vector3());
      this.rot.push(new THREE.Euler());
      this.spin.push(new THREE.Vector3());
      this.alive.push(false);
      this.mesh.setColorAt(i, black);
      this.dummy.position.set(0, -10, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    scene.add(this.mesh);

    // 土ぼこり：丸いぼかしの点
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    this.dustPos = new Float32Array(this.D * 3).fill(-10);
    this.dustCol = new Float32Array(this.D * 4);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    dg.setAttribute('color', new THREE.BufferAttribute(this.dustCol, 4));
    this.dust = new THREE.Points(
      dg,
      new THREE.PointsMaterial({
        size: 0.5,
        map: new THREE.CanvasTexture(c),
        vertexColors: true,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.dust.frustumCulled = false;
    for (let i = 0; i < this.D; i++) {
      this.dustVel.push(new THREE.Vector3());
      this.dustLife.push(0);
    }
    scene.add(this.dust);
  }

  /** fromWall：壁に当たって割れた（欠片は手前へ跳ね返る） */
  burst(at: THREE.Vector3, colors: THREE.Color[], count: number, power: number, fromWall = false) {
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.N;
      this.pos[i]!.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.3) * 0.3, (Math.random() - 0.5) * 0.3));
      const dir = new THREE.Vector3(
        (Math.random() - 0.5) * (fromWall ? 1.6 : 1),
        Math.random() * 0.9 + 0.1,
        fromWall ? Math.random() * 0.6 : Math.random() - 0.7,
      ).normalize();
      this.vel[i]!.copy(dir).multiplyScalar((1.5 + Math.random() * 4.5) * power);
      this.spin[i]!.set(Math.random() * 30, Math.random() * 30, Math.random() * 30);
      this.alive[i] = true;
      this.mesh.setColorAt(i, colors[n % colors.length]!);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;

    for (let n = 0; n < 16; n++) {
      const i = this.dustCursor;
      this.dustCursor = (this.dustCursor + 1) % this.D;
      this.dustPos[i * 3] = at.x + (Math.random() - 0.5) * 0.4;
      this.dustPos[i * 3 + 1] = at.y + (Math.random() - 0.5) * 0.3;
      this.dustPos[i * 3 + 2] = at.z + (Math.random() - 0.5) * 0.4;
      this.dustVel[i]!.set((Math.random() - 0.5) * 1.6, Math.random() * 0.8, (Math.random() - 0.5) * 1.6);
      this.dustLife[i] = 1;
      const c = colors[0]!;
      this.dustCol[i * 4] = 0.75 + c.r * 0.25;
      this.dustCol[i * 4 + 1] = 0.7 + c.g * 0.25;
      this.dustCol[i * 4 + 2] = 0.62 + c.b * 0.25;
    }
  }

  update(dt: number) {
    if (dt <= 0) return;
    let moved = false;
    for (let i = 0; i < this.N; i++) {
      if (!this.alive[i]) continue;
      moved = true;
      const p = this.pos[i]!;
      const v = this.vel[i]!;
      v.y -= GRAVITY * dt;
      p.addScaledVector(v, dt);
      if (p.z < WALL_Z + 0.012) {
        p.z = WALL_Z + 0.012;
        if (v.z < 0) v.z *= -0.35;
      }
      const f = floorAt(p.x, p.z) + 0.01;
      if (p.y < f) {
        p.y = f;
        if (v.y < 0) v.y *= -0.3;
        v.x *= 0.6;
        v.z *= 0.6;
        this.spin[i]!.multiplyScalar(0.6);
        if (f > 0.1) {
          // 天板の上に残らないよう外へ
          const r = Math.hypot(p.x, p.z) || 1;
          v.x += (p.x / r) * SWEEP * dt * 2;
          v.z += (p.z / r) * SWEEP * dt * 2;
        } else if (v.lengthSq() < 0.01) this.alive[i] = false;
      }
      const r = this.rot[i]!;
      const s = this.spin[i]!;
      r.set(r.x + s.x * dt, r.y + s.y * dt, r.z + s.z * dt);
      this.dummy.position.copy(p);
      this.dummy.rotation.copy(r);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (moved) this.mesh.instanceMatrix.needsUpdate = true;

    let dusty = false;
    for (let i = 0; i < this.D; i++) {
      if (this.dustLife[i]! <= 0) continue;
      dusty = true;
      this.dustLife[i] = this.dustLife[i]! - dt * 1.1;
      const v = this.dustVel[i]!;
      v.multiplyScalar(Math.exp(-dt * 3));
      this.dustPos[i * 3] = this.dustPos[i * 3]! + v.x * dt;
      this.dustPos[i * 3 + 1] = this.dustPos[i * 3 + 1]! + (v.y + 0.25) * dt;
      this.dustPos[i * 3 + 2] = this.dustPos[i * 3 + 2]! + v.z * dt;
      this.dustCol[i * 4 + 3] = Math.max(0, this.dustLife[i]!) * 0.28;
    }
    // 土ぼこりが残っているときだけ送り直す（毎コマ全部を送ると、古いスマホでは無駄が大きい）
    if (dusty || this.dustWasAlive) {
      this.dust.geometry.attributes.position!.needsUpdate = true;
      this.dust.geometry.attributes.color!.needsUpdate = true;
    }
    this.dustWasAlive = dusty;
  }
}

export interface ShatterOptions {
  /** 叩いた点（world） */
  impact: THREE.Vector3;
  /** 叩いた向き（world、急須へ向かう向き） */
  dir: THREE.Vector3;
  power: number;
  /** 壁に当たって割れたときの壁の向き。破片は壁に沿って広がり、手前へは少しだけ飛ぶ */
  wallNormal?: THREE.Vector3;
}

export class ShardWorld {
  private breakages: Breakage[] = [];
  private piles: Pile[] = [];
  private debris: Debris;
  onImpact: ((e: ImpactEvent) => void) | null = null;
  private impactBudget = 0;
  private maxPiles: number = MAX_PILES_BY_QUALITY[2];

  /** 描画の細かさ（0〜2）に合わせて、残す山の数を変える */
  setQuality(q: 0 | 1 | 2) {
    this.maxPiles = MAX_PILES_BY_QUALITY[q];
  }

  constructor(private scene: THREE.Scene) {
    this.debris = new Debris(scene);
  }

  /** 急須を割る。急須の形はこのあと捨ててよい */
  shatter(model: KyusuModel, o: ShatterOptions) {
    const t0 = performance.now();
    model.root.updateMatrixWorld(true);
    const pieces: { buckets: TriBuckets; matrix: THREE.Matrix4 }[] = [];

    // 胴と蓋：網目を、種どうしの境の面で切って割る
    const split = (surface: Surface, mesh: THREE.Mesh, count: number, focusBias: number, wobble: number) => {
      const inv = mesh.matrixWorld.clone().invert();
      const local = o.impact.clone().applyMatrix4(inv);
      const tb = performance.now();
      const pts = pickSeeds(surface, count, local, focusBias, Math.random);
      const built = buildShards(surface, { pts, wobble, phase: Math.random() * 100 });
      if (import.meta.env.DEV) devPerf('shatter-build', performance.now() - tb, pts.length);
      for (const b of built) {
        if (!b.isEmpty()) pieces.push({ buckets: b, matrix: mesh.matrixWorld.clone() });
      }
    };
    split(model.bodySurface, model.body, 15 + Math.floor(Math.random() * 7 + o.power * 3), 0.5, 0.012);
    split(model.lidSurface, model.lidMesh, 3 + Math.floor(Math.random() * 2), 0.2, 0.006);

    const shards: Shard[] = [];
    const addShard = (geo: THREE.BufferGeometry, worldPos: THREE.Vector3, quat: THREE.Quaternion) => {
      const mesh = new THREE.Mesh(geo, model.materials);
      geo.computeBoundingSphere();
      mesh.castShadow = geo.boundingSphere!.radius > 0.07;
      mesh.receiveShadow = true;
      mesh.position.copy(worldPos);
      mesh.quaternion.copy(quat);
      this.scene.add(mesh);
      geo.computeBoundingSphere();
      const size = geo.boundingSphere!.radius;
      const rel = worldPos.clone().sub(o.impact);
      const dist = rel.length();
      const out = rel.clone().setY(rel.y * 0.4);
      if (o.wallNormal) out.addScaledVector(o.wallNormal, -0.7 * out.dot(o.wallNormal));
      out.normalize();
      const speed = ((3.4 + Math.random() * 3) * o.power) / (0.5 + dist * 1.1);
      const vel = out
        .multiplyScalar(speed)
        .addScaledVector(o.dir, 1.6 * o.power)
        .add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.6 + Math.random() * 2.4 * o.power, (Math.random() - 0.5) * 0.8));
      const ang = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar((10 + Math.random() * 22) / (0.4 + size * 4));
      const rr = Math.max(0.02, size * 0.7);
      const ts = performance.now();
      const support = supportPoints(geo);
      if (import.meta.env.DEV) devPerf('shatter-support', performance.now() - ts, 1);
      shards.push({ mesh, vel, ang, support, invI: 1 / (0.4 * rr * rr), size, sleeping: false, rest: 0, age: 0 });
    };

    for (const pc of pieces) {
      // 破片の重心を原点にして、world の位置に置く
      const c = pc.buckets.centroid();
      pc.buckets.translate(-c.x, -c.y, -c.z);
      const geo = pc.buckets.toGeometry();
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scl = new THREE.Vector3();
      pc.matrix.decompose(pos, quat, scl);
      addShard(geo, c.applyMatrix4(pc.matrix), quat);
    }
    // 注ぎ口・取っ手・つまみはそのまま 1 個ずつ
    for (const m of model.rigid) {
      const geo = m.geometry.clone();
      geo.computeBoundingBox();
      const c = geo.boundingBox!.getCenter(new THREE.Vector3());
      geo.translate(-c.x, -c.y, -c.z);
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scl = new THREE.Vector3();
      m.matrixWorld.decompose(pos, quat, scl);
      addShard(geo, c.applyMatrix4(m.matrixWorld), quat);
    }

    model.root.removeFromParent();
    model.disposeIntact();

    const clay = model.materials[1] as THREE.MeshStandardMaterial;
    const base = new THREE.Color(model.kyusu.look.color).convertSRGBToLinear();
    const dim = base.clone().multiplyScalar(0.7);
    this.debris.burst(o.impact, [clay.color, dim, clay.color.clone().multiplyScalar(0.75), base], 28 + Math.floor(o.power * 18), o.power, !!o.wallNormal);

    this.breakages.push({ shards, materials: model.materials, age: 0, disposeMaterials: model.disposeMaterials });
    if (import.meta.env.DEV) devPerf('shatter', performance.now() - t0, shards.length);
  }

  update(dt: number) {
    const t0 = performance.now();
    this.debris.update(dt);
    if (dt <= 0) return;
    this.impactBudget = Math.min(6, this.impactBudget + dt * 40);
    const h = dt / SUBSTEPS;
    for (const b of this.breakages) {
      b.age += dt;
      for (const s of b.shards) {
        if (s.sleeping) continue;
        s.age += dt;
        for (let k = 0; k < SUBSTEPS; k++) this.step(s, h);
        if (s.age > 4.5) s.sleeping = true;
      }
    }
    // 全部止まった（か、時間が経った）ものは 1 つの形にまとめて山にする
    const done = this.breakages.filter((b) => b.shards.every((s) => s.sleeping) || b.age > 5);
    if (done.length) {
      this.breakages = this.breakages.filter((b) => !done.includes(b));
      for (const b of done) this.toPile(b);
    }
    if (import.meta.env.DEV) devPerf('physics', performance.now() - t0, this.activeCount);
  }

  private step(s: Shard, dt: number) {
    const m = s.mesh;
    s.vel.y -= GRAVITY * dt;
    s.vel.multiplyScalar(Math.exp(-dt * 0.15));
    m.position.addScaledVector(s.vel, dt);
    const w = s.ang.length();
    if (w > 1e-5) {
      _q.setFromAxisAngle(_t.copy(s.ang).divideScalar(w), w * dt);
      m.quaternion.premultiply(_q).normalize();
    }

    // 台の側面にめり込んだら外へ押し出す
    const rh = Math.hypot(m.position.x, m.position.z);
    if (rh < PED_R + s.size * 0.3 && m.position.y < PED_H - 0.03) {
      const nx = m.position.x / (rh || 1);
      const nz = m.position.z / (rh || 1);
      m.position.x = nx * (PED_R + s.size * 0.3);
      m.position.z = nz * (PED_R + s.size * 0.3);
      const vn = s.vel.x * nx + s.vel.z * nz;
      if (vn < 0) {
        s.vel.x -= (1 + RESTITUTION) * vn * nx;
        s.vel.z -= (1 + RESTITUTION) * vn * nz;
      }
    }

    // 奥の壁にめり込んだら手前へ押し出し、跳ね返す
    let wallPen = 0;
    for (const sp of s.support) {
      _p.copy(sp).applyQuaternion(m.quaternion).add(m.position);
      wallPen = Math.max(wallPen, WALL_Z - _p.z);
    }
    if (wallPen > 0) {
      m.position.z += wallPen;
      if (s.vel.z < 0) {
        s.vel.z *= -RESTITUTION;
        s.vel.x *= 0.8;
        s.ang.multiplyScalar(0.8);
      }
    }

    // いちばん深く床にめり込んだ点で、押し返しと摩擦（回転も伝える）
    let deepest = 0;
    let contact: THREE.Vector3 | null = null;
    let floorY = 0;
    for (const sp of s.support) {
      _p.copy(sp).applyQuaternion(m.quaternion).add(m.position);
      const f = floorAt(_p.x, _p.z);
      const pen = f - _p.y;
      if (pen > deepest) {
        deepest = pen;
        contact = (contact ?? new THREE.Vector3()).copy(_p);
        floorY = f;
      }
    }
    if (!contact) {
      s.rest = 0;
      return;
    }
    m.position.y += deepest;
    contact.y += deepest;
    _r.subVectors(contact, m.position);
    _vr.copy(s.ang).cross(_r).add(s.vel);
    const vn = _vr.y;
    if (vn < 0) {
      _rxn.copy(_r).cross(UP);
      const denom = 1 + _rxn.lengthSq() * s.invI;
      const j = (-(1 + (vn < -1.2 ? RESTITUTION : 0)) * vn) / denom;
      s.vel.y += j;
      s.ang.addScaledVector(_rxn, j * s.invI);
      // 摩擦
      _t.set(_vr.x, 0, _vr.z);
      const vt = _t.length();
      if (vt > 1e-5) {
        _t.divideScalar(vt);
        const rxt = _r.clone().cross(_t);
        const denomT = 1 + rxt.lengthSq() * s.invI;
        const jt = Math.min(FRICTION * j, vt / denomT);
        s.vel.addScaledVector(_t, -jt);
        s.ang.addScaledVector(rxt, -jt * s.invI);
      }
      if (-vn > 1.4 && this.onImpact && this.impactBudget >= 1) {
        this.impactBudget -= 1;
        this.onImpact({ speed: -vn, size: s.size, x: m.position.x });
      }
    }
    s.ang.multiplyScalar(Math.exp(-dt * 2.5));
    if (floorY > 0.1) {
      // 天板の上：外へ滑らせる
      const r = Math.hypot(m.position.x, m.position.z);
      const ux = r > 1e-3 ? m.position.x / r : 1;
      const uz = r > 1e-3 ? m.position.z / r : 0;
      s.vel.x += ux * SWEEP * dt;
      s.vel.z += uz * SWEEP * dt;
      s.rest = 0;
      return;
    }
    if (s.vel.lengthSq() < 0.03 && s.ang.lengthSq() < 0.6) {
      s.rest += dt;
      if (s.rest > 0.3) s.sleeping = true;
    } else s.rest = 0;
  }

  private toPile(b: Breakage) {
    const merged = new TriBuckets();
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    const nm = new THREE.Matrix3();
    for (const s of b.shards) {
      s.mesh.updateMatrix();
      nm.getNormalMatrix(s.mesh.matrix);
      const g = s.mesh.geometry;
      const pos = g.getAttribute('position') as THREE.BufferAttribute;
      const nor = g.getAttribute('normal') as THREE.BufferAttribute;
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (const grp of g.groups) {
        const mi = grp.materialIndex ?? 0;
        if (mi >= MAT_COUNT) continue;
        for (let i = grp.start; i < grp.start + grp.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(s.mesh.matrix);
          n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
          merged.pos[mi]!.push(v.x, v.y, v.z);
          merged.nrm[mi]!.push(n.x, n.y, n.z);
          merged.uv[mi]!.push(uv.getX(i), uv.getY(i));
        }
      }
      s.mesh.removeFromParent();
      g.dispose();
    }
    const mesh = new THREE.Mesh(merged.toGeometry(), b.materials);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    this.scene.add(mesh);
    this.piles.push({ mesh, disposeMaterials: b.disposeMaterials });
    while (this.piles.length > this.maxPiles) {
      const old = this.piles.shift()!;
      old.mesh.removeFromParent();
      old.mesh.geometry.dispose();
      old.disposeMaterials();
    }
  }

  /** 破片をすべて片付ける（新しい回の始まり） */
  clear() {
    for (const b of this.breakages) {
      for (const s of b.shards) {
        s.mesh.removeFromParent();
        s.mesh.geometry.dispose();
      }
      b.disposeMaterials();
    }
    this.breakages = [];
    for (const p of this.piles) {
      p.mesh.removeFromParent();
      p.mesh.geometry.dispose();
      p.disposeMaterials();
    }
    this.piles = [];
  }

  get activeCount() {
    return this.breakages.reduce((s, b) => s + b.shards.length, 0);
  }
}
