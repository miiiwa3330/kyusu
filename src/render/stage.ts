// 3D の舞台：レンダラー・光・床・検品台・カメラ。毎フレームの更新と、ヒットストップ・スローモーション・画面の揺れ
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** 検品台（ろくろ台）の半径と高さ。急須はこの上に立つ */
export const PED_R = 0.64;
export const PED_H = 0.36;
/** 奥の壁の位置（z）。割るときは急須をここへ投げつける */
export const WALL_Z = -1.3;

/** 急須（取っ手・注ぎ口込み）が横いっぱいに入る幅 */
const FIT_WIDTH = 2.3;
const CAM_DIST = 5.2;
const CAM_PITCH = THREE.MathUtils.degToRad(30);

export type Updater = (dt: number, realDt: number) => void;

function slateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2a2622';
  ctx.fillRect(0, 0, 256, 256);
  const img = ctx.getImageData(0, 0, 256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 22;
    img.data[i] = img.data[i]! + n;
    img.data[i + 1] = img.data[i + 1]! + n;
    img.data[i + 2] = img.data[i + 2]! + n;
  }
  ctx.putImageData(img, 0, 0);
  // 板の継ぎ目
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 5);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function woodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5b3d26';
  ctx.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = `rgba(${Math.random() < 0.5 ? '30,18,10' : '120,86,56'},${0.15 + Math.random() * 0.25})`;
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    const y = Math.random() * 64;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(80, y + (Math.random() - 0.5) * 10, 170, y + (Math.random() - 0.5) * 10, 256, y);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 奥の壁：暗い土壁（藁すさの混じった塗り壁） */
function plasterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4a3d31';
  ctx.fillRect(0, 0, 512, 512);
  const img = ctx.getImageData(0, 0, 512, 512);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 26;
    img.data[i] = img.data[i]! + n;
    img.data[i + 1] = img.data[i + 1]! + n * 0.9;
    img.data[i + 2] = img.data[i + 2]! + n * 0.8;
  }
  ctx.putImageData(img, 0, 0);
  // 塗りむら
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '20,14,8' : '110,90,70'},${0.04 + Math.random() * 0.05})`;
    ctx.beginPath();
    ctx.ellipse(Math.random() * 512, Math.random() * 512, 30 + Math.random() * 90, 20 + Math.random() * 60, Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // 藁すさ
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const a = Math.random() * Math.PI;
    const l = 3 + Math.random() * 9;
    ctx.strokeStyle = `rgba(${170 + Math.random() * 40},${140 + Math.random() * 30},${80 + Math.random() * 30},${0.25 + Math.random() * 0.3})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 60);
  readonly pedestal: THREE.Group;
  /** 見た目のための時間の速さ（ヒットストップで 0、スローで 0.3 など） */
  timeScale = 1;
  /** 開発の確かめ用：時間を止めて、描くだけにする（tools/shots が使う） */
  paused = false;
  private updaters: Updater[] = [];
  private shakeAmp = 0;
  private hitStopLeft = 0;
  private slowLeft = 0;
  private slowScale = 1;
  private last = performance.now();
  private camBase = new THREE.Vector3();
  private camTarget = new THREE.Vector3(0, PED_H + 0.22, -0.15);
  /** 画面上の HUD と下のボタンの分、急須を見える帯の真ん中に寄せる（px） */
  private viewShiftPx = 0;
  /**
   * 描画の細かさ（2 = 高い、1 = 中、0 = 低い）。古いスマホでも 60fps に近づけるよう、遅ければ自動で下げる。
   * 下げるのは解像度・影の細かさと更新の回数・残す破片の山の数（docs/tech/stack.md「重さ」）
   */
  quality: 0 | 1 | 2 = 2;
  private qualityListeners: ((q: 0 | 1 | 2) => void)[] = [];
  private keyLight!: THREE.SpotLight;
  private frameNo = 0;
  private pixelRatio = Math.min(window.devicePixelRatio, 2);
  private slowTime = 0;
  private sampleTime = 0;
  private sampleFrames = 0;
  private raycaster = new THREE.Raycaster();
  private plane = new THREE.Plane();

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    host.appendChild(this.renderer.domElement);

    const scene = this.scene;
    scene.background = new THREE.Color(0x14100c);
    scene.fog = new THREE.Fog(0x14100c, 6, 13);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;

    scene.add(new THREE.HemisphereLight(0xffe2c0, 0x1a1410, 0.5));
    const key = new THREE.SpotLight(0xffe3c4, 60, 14, THREE.MathUtils.degToRad(34), 0.55, 1.6);
    key.position.set(-1.6, 4.6, 2.6);
    key.target.position.set(0, PED_H, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 10;
    scene.add(key, key.target);
    this.keyLight = key;
    const rim = new THREE.DirectionalLight(0x9fb6ff, 0.9);
    rim.position.set(2.5, 2.2, -3);
    scene.add(rim);
    const fill = new THREE.PointLight(0xffb37a, 3, 6, 1.5);
    fill.position.set(2, 1.4, 2.5);
    scene.add(fill);

    // 床（濡れた石の作業台）
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ map: slateTexture(), roughness: 0.55, metalness: 0.05, envMapIntensity: 0.4 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // 奥の壁と、下の腰板
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 6),
      new THREE.MeshStandardMaterial({ map: plasterTexture(), roughness: 0.95, metalness: 0 }),
    );
    wall.position.set(0, 3, WALL_Z);
    wall.receiveShadow = true;
    scene.add(wall);
    const skirting = new THREE.Mesh(
      new THREE.BoxGeometry(14, 0.32, 0.05),
      new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x6a5240, roughness: 0.7 }),
    );
    skirting.position.set(0, 0.16, WALL_Z + 0.025);
    skirting.receiveShadow = true;
    scene.add(skirting);

    // 検品台：木の胴と、少し明るい天板
    this.pedestal = new THREE.Group();
    const wood = woodTexture();
    const side = new THREE.Mesh(
      new THREE.CylinderGeometry(PED_R, PED_R * 1.06, PED_H - 0.04, 48, 1, true),
      new THREE.MeshStandardMaterial({ map: wood, roughness: 0.7 }),
    );
    side.position.y = (PED_H - 0.04) / 2;
    side.castShadow = true;
    side.receiveShadow = true;
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(PED_R, PED_R, 0.04, 48),
      new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.45, metalness: 0.02 }),
    );
    top.position.y = PED_H - 0.02;
    top.receiveShadow = true;
    top.castShadow = true;
    this.pedestal.add(side, top);
    scene.add(this.pedestal);

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  setViewShift(px: number) {
    this.viewShiftPx = px;
    this.resize();
  }

  resize() {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // 横幅に急須が収まるよう縦の画角を決める（縦長ほど広くなる。上限あり）
    const tanH = FIT_WIDTH / 2 / CAM_DIST;
    const vfov = THREE.MathUtils.radToDeg(2 * Math.atan(tanH / Math.min(aspect, 0.75)));
    this.camera.fov = THREE.MathUtils.clamp(vfov, 30, 62);
    this.camBase.set(0, Math.sin(CAM_PITCH), Math.cos(CAM_PITCH)).multiplyScalar(CAM_DIST).add(this.camTarget);
    this.camera.position.copy(this.camBase);
    this.camera.lookAt(this.camTarget);
    if (this.viewShiftPx) this.camera.setViewOffset(w, h, 0, this.viewShiftPx, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  onUpdate(fn: Updater) {
    this.updaters.push(fn);
    return () => {
      this.updaters = this.updaters.filter((f) => f !== fn);
    };
  }

  /** 叩いた瞬間に時間を止める（ms） */
  hitStop(ms: number) {
    this.hitStopLeft = Math.max(this.hitStopLeft, ms / 1000);
  }

  slowMo(scale: number, ms: number) {
    this.slowScale = scale;
    this.slowLeft = ms / 1000;
  }

  shake(amount: number) {
    this.shakeAmp = Math.max(this.shakeAmp, amount);
  }

  /** 画面の点（clientX/Y）を、奥行き z の縦の面の上の 3D の点にする（急須を指で持つため） */
  pointerToWorld(clientX: number, clientY: number, z = 0, out = new THREE.Vector3()): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    this.plane.set(new THREE.Vector3(0, 0, 1), -z);
    return this.raycaster.ray.intersectPlane(this.plane, out);
  }

  /** 3D の点を画面の点（clientX/Y）にする */
  worldToScreen(v: THREE.Vector3): { x: number; y: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const p = v.clone().project(this.camera);
    return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
  }

  /** いまの絵を画像にする（共有の画像に使う） */
  snapshot(type = 'image/jpeg', quality = 0.88): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL(type, quality);
  }

  /** 描画の細かさが変わったら呼ぶ（破片の山の数などを合わせる） */
  onQuality(fn: (q: 0 | 1 | 2) => void) {
    this.qualityListeners.push(fn);
    fn(this.quality);
  }

  setQuality(q: 0 | 1 | 2) {
    if (q === this.quality) return;
    this.quality = q;
    this.pixelRatio = Math.min(window.devicePixelRatio, q === 2 ? 2 : q === 1 ? 1.5 : 1.15);
    this.renderer.setPixelRatio(this.pixelRatio);
    // 影の細かさ（材質を作り直さずに済む変え方だけを使う）
    const size = q === 2 ? 1024 : 512;
    for (const l of [this.keyLight]) {
      if (l.shadow.mapSize.x !== size) {
        l.shadow.mapSize.set(size, size);
        l.shadow.map?.dispose();
        (l.shadow as { map: THREE.WebGLRenderTarget | null }).map = null;
      }
    }
    // 低いときは、影を 3 コマに 1 回だけ描き直す
    this.renderer.shadowMap.autoUpdate = q > 0;
    this.renderer.shadowMap.needsUpdate = true;
    this.resize();
    for (const fn of this.qualityListeners) fn(q);
    if (import.meta.env.DEV) console.info(`[kyusu] 描画の細かさを ${q} にした`);
  }

  /** 1.5 秒ずつ平均のフレーム時間を見て、遅ければ（50fps 未満が 2 回続けば）描画の細かさを一段下げる */
  private adaptQuality(realDt: number) {
    if (realDt <= 0 || document.hidden) return;
    this.sampleTime += realDt;
    this.sampleFrames++;
    if (this.sampleTime < 1.5) return;
    const avg = this.sampleTime / this.sampleFrames;
    this.sampleTime = 0;
    this.sampleFrames = 0;
    if (avg > 1 / 50) this.slowTime++;
    else this.slowTime = 0;
    if (this.slowTime >= 2 && this.quality > 0) {
      this.slowTime = 0;
      this.setQuality((this.quality - 1) as 0 | 1);
    }
  }

  private frame() {
    const now = performance.now();
    const realDt = this.paused ? 0 : Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    let scale = 1;
    if (this.hitStopLeft > 0) {
      this.hitStopLeft -= realDt;
      scale = 0;
    } else if (this.slowLeft > 0) {
      this.slowLeft -= realDt;
      scale = this.slowScale;
    }
    this.timeScale = scale;
    const dt = realDt * scale;
    this.adaptQuality(realDt);
    for (const fn of this.updaters) fn(dt, realDt);

    // 揺れ（実時間で減る。ヒットストップ中も揺れる）
    if (this.shakeAmp > 0.0005) {
      const a = this.shakeAmp;
      this.camera.position.set(
        this.camBase.x + (Math.random() - 0.5) * a,
        this.camBase.y + (Math.random() - 0.5) * a,
        this.camBase.z + (Math.random() - 0.5) * a * 0.5,
      );
      this.camera.lookAt(this.camTarget);
      this.shakeAmp *= Math.exp(-realDt * 14);
    } else if (this.shakeAmp > 0) {
      this.shakeAmp = 0;
      this.camera.position.copy(this.camBase);
      this.camera.lookAt(this.camTarget);
    }
    this.frameNo++;
    if (!this.renderer.shadowMap.autoUpdate && this.frameNo % 3 === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
}
