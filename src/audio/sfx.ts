// 効果音。割れる音だけは陶器の録音（CC0。docs/tech/credits.md）を使い、ほかは Web Audio で合成する
// （2026-12-07 オーナー決定。合成だとガラスのような音になったため。docs/design/README.md「音」）
// 揺らぎ（毎回少し違う音）には Math.random を使う。遊びの結果には関わらない

type Kind = 'porcelain' | 'clay';

/** 割れる音の録音（public/sfx/）。陶器の器が硬い床で割れる音を 1 回分ずつ切り出したもの */
const SMASH_FILES = [1, 2, 3, 4, 5].map((n) => `/sfx/smash-${n}.mp3`);

export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private dry!: GainNode;
  private wet!: GainNode;
  private noise!: AudioBuffer;
  private muted = false;
  private lastBounce = 0;
  private pourGain: GainNode | null = null;
  private pourFilter: BiquadFilterNode | null = null;
  private lastGurgle = 0;
  /** 録音のデータ（読み込みはすぐ始め、音にするのは最初のタップのあと） */
  private smashData: Promise<ArrayBuffer[]> | null = null;
  private smashBuffers: AudioBuffer[] = [];
  private lastSmash = -1;

  /** 録音を先に読み込んでおく（音を鳴らせるようになる前でもよい） */
  preload() {
    if (this.smashData) return;
    this.smashData = Promise.all(
      SMASH_FILES.map((f) =>
        fetch(f)
          .then((r) => (r.ok ? r.arrayBuffer() : new ArrayBuffer(0)))
          .catch(() => new ArrayBuffer(0)),
      ),
    );
  }

  private decodeSamples() {
    const ctx = this.ctx;
    if (!ctx || this.smashBuffers.length) return;
    this.preload();
    void this.smashData!.then(async (bufs) => {
      const out: AudioBuffer[] = [];
      for (const b of bufs) {
        if (!b.byteLength) continue;
        try {
          // Safari の古い版は Promise を返さないので、受け取り口でも受ける
          out.push(await new Promise<AudioBuffer>((res, rej) => void ctx.decodeAudioData(b.slice(0), res, rej)?.catch?.(rej)));
        } catch {
          /* 読めない録音は使わない（合成の音で代わりに鳴らす） */
        }
      }
      this.smashBuffers = out;
    });
  }

  /** 最初のタップで呼ぶ（ブラウザは操作なしに音を鳴らせない） */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC({ latencyHint: 'interactive' });
      this.ctx = ctx;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 10;
      comp.ratio.value = 5;
      comp.attack.value = 0.002;
      comp.release.value = 0.15;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(comp).connect(ctx.destination);
      this.dry = ctx.createGain();
      this.dry.connect(this.master);
      // 作業場の短い響き
      const conv = ctx.createConvolver();
      conv.buffer = this.impulse(0.7, 3.2);
      this.wet = ctx.createGain();
      this.wet.gain.value = 0.22;
      this.wet.connect(conv).connect(this.master);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.decodeSamples();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.02);
  }

  get isMuted() {
    return this.muted;
  }

  private impulse(sec: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * sec);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  private out(pan = 0, wet = 1): AudioNode {
    const ctx = this.ctx!;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.dry);
    if (wet > 0) {
      const w = ctx.createGain();
      w.gain.value = wet;
      p.connect(w).connect(this.wet);
    }
    return p;
  }

  /** 減衰する正弦波 */
  private tone(at: number, freq: number, gain: number, decay: number, dest: AudioNode, type: OscillatorType = 'sine', bendTo?: number) {
    const ctx = this.ctx!;
    // 聞こえない高さ（標本化の上限の近く）は鳴らさない
    if (freq > ctx.sampleRate * 0.45) return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (bendTo) o.frequency.exponentialRampToValueAtTime(bendTo, at + decay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    o.connect(g).connect(dest);
    o.start(at);
    o.stop(at + decay + 0.02);
  }

  /** 帯域を絞った雑音 */
  private hiss(at: number, dur: number, gain: number, type: BiquadFilterType, freq: number, q: number, dest: AudioNode, attack = 0.001) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(at, Math.random() * 0.5);
    s.stop(at + dur + 0.02);
  }

  /** 陶器の「チン」：かみ合わない倍音を重ねる */
  private tink(at: number, f: number, gain: number, decay: number, pan: number) {
    const dest = this.out(pan, 0.8);
    this.tone(at, f, gain, decay, dest);
    this.tone(at, f * 2.76, gain * 0.5, decay * 0.6, dest);
    this.tone(at, f * 5.4, gain * 0.25, decay * 0.35, dest);
  }

  private get ready() {
    return !!this.ctx && !this.muted;
  }

  /**
   * 叩く：澄んだ音（良い）／鈍い音（ひびの疑い）。
   * ring は響きの段階（0〜10。2026-12-07 オーナー指定で 10 段階・えげつなく）：
   * 上がるほど余韻が長く（1.1 秒 → 約 6 秒）、4 から少しずれた音を重ねて余韻がわんわん揺れ、
   * 6 から 5 度と 8 度の和音、8 から寺の鐘のような低い「ゴーン」、10 は高い倍音の合唱がふくらむ
   */
  tap(dull: boolean, kind: Kind, ring = 0) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.005;
    const dest = this.out(0, 0.9);
    this.hiss(t, 0.012, 0.5, 'highpass', 3000, 0.7, dest);
    if (dull) {
      const f = 480 + Math.random() * 80;
      this.tone(t, f, 0.5, 0.07, dest);
      this.tone(t, f * 2.1, 0.2, 0.045, dest);
      this.hiss(t, 0.06, 0.35, 'lowpass', 900, 1, dest);
      return;
    }
    const f = (kind === 'porcelain' ? 1650 : 1180) * (0.94 + Math.random() * 0.12);
    const len = 1.1 * (1 + 0.45 * ring);
    // 音を重ねるほど大きくなりすぎないよう、上の段階は 1 つ 1 つを少し小さくする
    const g = ring >= 6 ? 0.8 : 1;
    this.tone(t, f, (0.36 + 0.015 * Math.min(ring, 5)) * g, len, dest);
    this.tone(t, f * 2.71, 0.17 * g, 0.7 * (1 + 0.35 * ring), dest);
    this.tone(t, f * 5.15, 0.08 * g, 0.4 * (1 + 0.25 * ring), dest);
    this.tone(t, f * 8.93, (0.04 + 0.004 * ring) * g, 0.22 * (1 + 0.25 * ring), dest);
    // 4 から：少しずれた音でうなり（いい器の鳴り）
    if (ring >= 4) this.tone(t, f * 1.004, (0.08 + 0.015 * (ring - 4)) * g, len * 0.95, dest);
    // 6 から：5 度と 8 度が鳴って和音になる
    if (ring >= 6) {
      this.tone(t + 0.02, f * 1.5, 0.05 + 0.01 * (ring - 6), len * 0.8, dest);
      this.tone(t + 0.04, f * 2, 0.04 + 0.01 * (ring - 6), len * 0.7, dest);
    }
    // 8 から：寺の鐘のような低い「ゴーン」
    if (ring >= 8) {
      this.tone(t, f / 4, 0.22, len, dest);
      this.tone(t, (f / 4) * 1.007, 0.12, len * 0.9, dest);
      this.tone(t, f / 2, 0.1, len * 0.8, dest);
    }
    // 10：高い倍音の合唱が、ゆっくりふくらんで消える
    if (ring >= 10) {
      for (const [m, d] of [
        [3, 0.997],
        [3, 1.003],
        [4, 1],
        [6, 0.998],
        [6, 1.002],
      ] as const) {
        this.swell(t, f * m * d, 0.025, 0.7, len * 0.9, dest);
      }
    }
  }

  /** ゆっくりふくらんで、ゆっくり消える音（響きのいちばん上の合唱） */
  private swell(at: number, freq: number, gain: number, attack: number, dur: number, dest: AudioNode) {
    const ctx = this.ctx!;
    if (freq > ctx.sampleRate * 0.45) return;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(freq, at);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0.0001, at);
    gn.gain.exponentialRampToValueAtTime(gain, at + attack);
    gn.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(gn).connect(dest);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  /** 見た目のきらめきが 7 以上の急須が台に乗ったとき：上へ駆け上がる「シャラララン」。段階で音の数と高さが増える */
  shimmer(level: number) {
    if (!this.ready || level < 7) return;
    const t = this.ctx!.currentTime + 0.02;
    const dest = this.out(0, 1);
    const notes = 5 + (level - 7) * 3;
    const base = 1568;
    const scale = [0, 2, 4, 7, 9];
    for (let i = 0; i < notes; i++) {
      const step = scale[i % 5]! + 12 * Math.floor(i / 5);
      this.tone(t + i * 0.045, base * Math.pow(2, step / 12), 0.05, 0.5 + (level - 7) * 0.2, dest);
    }
  }

  /** 水の筋が 7 以上のとき、注いでいる間にときどき鳴る小さなきらめきの音 */
  glint(level: number) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.005;
    const f = 2600 + Math.random() * 1800 + (level - 7) * 300;
    this.tone(t, f, 0.025 + 0.006 * (level - 7), 0.35, this.out(Math.random() * 0.6 - 0.3, 1));
  }

  /** 録音を 1 つ鳴らす。同じものが続かないように選ぶ */
  private sample(at: number, rate: number, gain: number, pan: number): boolean {
    const n = this.smashBuffers.length;
    if (!n) return false;
    let i = Math.floor(Math.random() * n);
    if (n > 1 && i === this.lastSmash) i = (i + 1) % n;
    this.lastSmash = i;
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.smashBuffers[i]!;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.out(pan, 0.7));
    src.start(at);
    return true;
  }

  /**
   * 割れる。power は勢い（ラッシュ・名品で大きく）。
   * 陶器の録音を芯にして、壁に当たった「ドンッ」という低い重さを合成で足す。
   * 録音がまだ読めていないときは、低めの合成の音だけで鳴らす（高い「チン」を重ねるとガラスに聞こえる）
   */
  smash(kind: Kind, power = 1) {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.002;
    const center = this.out(0, 0.6);
    // 磁器は少し高く硬く、土ものは低く
    const rate = (kind === 'porcelain' ? 1.08 : 0.9) * (0.94 + Math.random() * 0.12);
    const played = this.sample(t, rate, Math.min(1.25, 0.8 + power * 0.25), (Math.random() - 0.5) * 0.3);
    if (played && power > 1.3) {
      // 大物：もう 1 つ、少し遅らせて低く重ねる（破片が多く散る音）
      this.sample(t + 0.035, rate * 0.86, 0.6, (Math.random() - 0.5) * 0.8);
    }
    // 壁に当たった重さ
    this.tone(t, 150, 0.55 * Math.min(1.5, power), 0.16, center, 'sine', 48);
    this.hiss(t, 0.09, 0.45, 'lowpass', 900, 0.8, center);
    if (!played) {
      // 録音の代わり：乾いた「ガシャ」（高い倍音は短く切る）
      this.hiss(t, 0.02, 0.8, 'highpass', 2200, 0.6, center);
      this.hiss(t, 0.28, 0.7, 'bandpass', 1300 * rate, 0.6, center, 0.003);
      for (let i = 0; i < 10; i++) this.clack(t + Math.random() * 0.25, 0.08 + Math.random() * 0.06, (Math.random() - 0.5) * 1.2);
    }
    if (power > 1.3) {
      this.tone(t, 70, 0.6, 0.6, center, 'sine', 40);
      this.hiss(t, 0.9, 0.25, 'lowpass', 600, 0.5, center, 0.01);
    }
  }

  /** 陶器の破片が当たる「カチャ」：短い雑音と、すぐ消える低めの鳴り（長く響かせるとガラスになる） */
  private clack(at: number, gain: number, pan: number, size = 0.5) {
    const dest = this.out(pan, 0.4);
    const f = (2600 - size * 1500) * (0.8 + Math.random() * 0.4);
    this.hiss(at, 0.03, gain * 1.2, 'bandpass', f, 1.6, dest);
    this.tone(at, f * 0.55, gain * 0.5, 0.025, dest, 'triangle');
  }

  /** 破片が床に当たる（物理から呼ぶ） */
  bounce(speed: number, size: number, x: number) {
    if (!this.ready) return;
    const now = this.ctx!.currentTime;
    if (now - this.lastBounce < 0.018) return;
    this.lastBounce = now;
    const g = Math.min(0.14, 0.025 + speed * 0.014) * (0.6 + Math.min(1, size * 6) * 0.4);
    this.clack(now, g, x * 0.4, Math.min(1, size * 5));
  }

  /** 出荷：シュッと滑って、ポンと判 */
  ship(good: boolean, combo: number) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.003;
    const dest = this.out(0.3, 0.5);
    this.hiss(t, 0.12, 0.25, 'bandpass', 2200, 0.8, dest, 0.03);
    if (good) {
      // 判子の音と、コンボで上がっていく鈴
      this.tone(t + 0.05, 220, 0.45, 0.08, dest, 'triangle', 140);
      const step = Math.min(combo, 24);
      const f = 880 * Math.pow(2, (step % 12) / 12) * (step >= 12 ? 2 : 1);
      this.tone(t + 0.07, f, 0.12, 0.35, this.out(0.2, 1));
      this.tone(t + 0.07, f * 1.5, 0.06, 0.3, this.out(0.2, 1));
    }
  }

  /** 不良品を出荷してしまった */
  claim() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.12;
    const dest = this.out(0, 0.3);
    this.tone(t, 160, 0.25, 0.32, dest, 'square', 110);
    this.tone(t, 166, 0.18, 0.32, dest, 'sawtooth', 112);
  }

  /** 良い品を割ってしまった */
  oops(big: boolean) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.25;
    const dest = this.out(0, 0.6);
    const notes = big ? [523, 494, 466, 440, 330] : [392, 370];
    notes.forEach((f, i) => this.tone(t + i * 0.14, f, 0.16, i === notes.length - 1 ? 0.8 : 0.16, dest, 'triangle'));
  }

  /** コンボの節目（×1.5・×2・×3） */
  comboUp(level: number) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.05;
    const dest = this.out(0, 0.8);
    const base = 660 * Math.pow(1.26, level);
    [1, 1.25, 1.5, 2].forEach((m, i) => this.tone(t + i * 0.05, base * m, 0.12, 0.3, dest, 'triangle'));
  }

  /**
   * 鑑定札の色が一段上がる「キュイン」。step（1〜）が上がるほど高く、明るく重ねる
   */
  upgrade(step: number) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.005;
    const dest = this.out(0, 0.7);
    const f = 520 * Math.pow(2, (step * 3) / 12);
    this.tone(t, f, 0.16, 0.16, dest, 'triangle', f * 2);
    this.tone(t + 0.03, f * 1.5, 0.08, 0.22, dest, 'sine', f * 3);
    if (step >= 3) this.tone(t + 0.06, f * 2, 0.06, 0.3, dest, 'sine');
  }

  /** 上がりかけて上がらない（はずれの予告）：上がってから、すっと下がる */
  fake() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.005;
    const dest = this.out(0, 0.5);
    this.tone(t, 900, 0.1, 0.12, dest, 'triangle', 1500);
    this.tone(t + 0.13, 1400, 0.09, 0.28, dest, 'triangle', 420);
  }

  /** 大当たりの演出の始まり：画面が暗くなる「ドンッ」 */
  blackout() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.005;
    const dest = this.out(0, 1);
    this.tone(t, 110, 0.9, 0.7, dest, 'sine', 38);
    this.hiss(t, 0.5, 0.35, 'lowpass', 400, 0.7, dest);
    this.tone(t, 55, 0.5, 1.1, dest, 'sine', 30);
  }

  /** 溜め：心臓の音のような低い 2 拍 */
  heartbeat() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.005;
    const dest = this.out(0, 0.3);
    this.tone(t, 70, 0.7, 0.18, dest, 'sine', 45);
    this.tone(t + 0.2, 62, 0.55, 0.22, dest, 'sine', 40);
  }

  /** 溜め：上がり続けるうなり（ms の間） */
  charge(ms: number) {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.005;
    const d = ms / 1000;
    const dest = this.out(0, 0.6);
    for (const [m, type] of [[1, 'sawtooth'], [1.5, 'triangle']] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(110 * m, t);
      o.frequency.exponentialRampToValueAtTime(880 * m, t + d);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(400, t);
      f.frequency.exponentialRampToValueAtTime(4000, t + d);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + d * 0.9);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.05);
      o.connect(f).connect(g).connect(dest);
      o.start(t);
      o.stop(t + d + 0.1);
    }
  }

  /** 金のしたたり（数え上げる額と、飛んでいく小判） */
  coin() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    const f = 2400 + Math.random() * 900;
    const dest = this.out((Math.random() - 0.5) * 0.6, 0.4);
    this.tone(t, f, 0.05, 0.08, dest, 'square');
    this.tone(t, f * 1.5, 0.03, 0.12, dest, 'sine');
  }

  /** 札が売上に届いた：紙の「ぱさっ」 */
  bill() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    const dest = this.out((Math.random() - 0.5) * 0.6, 0.3);
    this.hiss(t, 0.05, 0.22, 'bandpass', 3200 + Math.random() * 1200, 0.9, dest, 0.004);
    this.hiss(t + 0.03, 0.04, 0.12, 'highpass', 5000, 0.7, dest, 0.003);
  }

  /** 札束が売上に届いた：重い「どさっ」と、紙のこすれ */
  bundle() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    const dest = this.out((Math.random() - 0.5) * 0.4, 0.35);
    this.tone(t, 150, 0.35, 0.14, dest, 'sine', 55);
    this.hiss(t, 0.08, 0.3, 'lowpass', 900, 0.8, dest, 0.002);
    this.hiss(t + 0.01, 0.06, 0.14, 'bandpass', 2600, 1, dest, 0.003);
    this.tone(t + 0.02, 2900 + Math.random() * 600, 0.025, 0.1, dest, 'square');
  }

  /**
   * 大当たりのファンファーレ。rank は等級の高さ（逸品 4・名品 5・絶品 6・国宝級 7・幻 8）。
   * 高いほど和音が厚く、長く、きらめきが多い。幻は鐘と、低い響きの上に重ねる
   */
  jackpot(rank: number) {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.03;
    const dest = this.out(0, 1);
    const big = rank >= 6;
    // 金管のような和音（のこぎり波を低域だけ通す）
    const brass = (at: number, f: number, dur: number, gain: number) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(600, at);
      lp.frequency.linearRampToValueAtTime(2600, at + 0.08);
      lp.frequency.exponentialRampToValueAtTime(900, at + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(gain, at + 0.03);
      g.gain.setValueAtTime(gain, at + dur * 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(lp).connect(g).connect(dest);
      o.start(at);
      o.stop(at + dur + 0.05);
    };
    if (rank <= 5) {
      const chord = rank <= 4 ? [587, 740, 880] : [587, 740, 880, 1175];
      chord.forEach((f, i) => {
        this.tone(t + i * 0.06, f, 0.13, 1.1, dest, 'triangle');
        this.tone(t + i * 0.06, f * 2, 0.04, 0.8, dest);
      });
      for (let i = 0; i < (rank <= 4 ? 8 : 16); i++) this.tink(t + 0.25 + i * 0.05, 3000 + Math.random() * 3000, 0.045, 0.3, (Math.random() - 0.5) * 1.6);
      return;
    }
    if (rank >= 8) {
      // 幻：大きな鐘
      this.tone(t, 196, 0.5, 4, dest);
      this.tone(t, 196 * 2.76, 0.18, 2.6, dest);
      this.tone(t, 196 * 5.4, 0.08, 1.6, dest);
      this.tone(t, 98, 0.4, 4.5, dest);
    }
    // ジャジャーン → 上がる 3 連 → 長い和音
    const root = rank >= 8 ? 392 : rank >= 7 ? 349 : 330;
    const triad = [1, 1.26, 1.5, 2];
    triad.forEach((m) => brass(t, root * m, 0.32, 0.07));
    [0.36, 0.48, 0.6].forEach((d, i) => triad.forEach((m) => brass(t + d, root * m * Math.pow(1.122, i + 1), 0.1, 0.05)));
    triad.forEach((m) => brass(t + 0.74, root * 2 * m, big ? 2.2 : 1.4, 0.06));
    for (let i = 0; i < (rank >= 8 ? 48 : rank >= 7 ? 34 : 22); i++) {
      this.tink(t + 0.74 + i * 0.045, 2800 + Math.random() * 3500, 0.04, 0.35, (Math.random() - 0.5) * 1.8);
    }
  }

  /** 売上 ×3（フィーバー）に入った */
  fever() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.02;
    const dest = this.out(0, 0.8);
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(t + i * 0.045, f, 0.1, 0.35, dest, 'square'));
  }

  /** 割り放題の始まり：太鼓 */
  rush() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.02;
    const dest = this.out(0, 0.6);
    [0, 0.12, 0.24, 0.3].forEach((d, i) => {
      this.tone(t + d, i === 3 ? 90 : 120, 0.7, 0.25, dest, 'sine', 50);
      this.hiss(t + d, 0.06, 0.3, 'lowpass', 1200, 1, dest);
    });
  }

  /** 台に乗る「コトッ」と、蓋の合わせ不良の「カタカタ」 */
  land(rattle: boolean) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.002;
    const dest = this.out(-0.2, 0.3);
    this.tone(t, 300, 0.16, 0.05, dest, 'triangle', 180);
    this.hiss(t, 0.03, 0.12, 'bandpass', 2400, 1, dest);
    if (rattle) {
      for (let i = 0; i < 6; i++) {
        const at = t + 0.06 + i * 0.055 + Math.random() * 0.01;
        this.tink(at, 2300 + Math.random() * 500, 0.05 * (1 - i / 7), 0.03, -0.1);
      }
    }
  }

  /**
   * 注ぐ水の音（毎フレーム呼ぶ）。flow は 0〜1 の量、rough は筋の乱れ。
   * 細い雑音を鳴らし続け、量で大きさと高さを変える。乱れているときは「ごぼっ」を混ぜる
   */
  pour(flow: number, rough: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (!this.pourGain) {
      if (flow <= 0) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1400;
      f.Q.value = 0.9;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 400;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(hp).connect(g).connect(this.out(0.25, 0.5));
      src.start();
      this.pourGain = g;
      this.pourFilter = f;
    }
    this.pourGain.gain.setTargetAtTime(flow * 0.3, t, flow > 0 ? 0.03 : 0.06);
    if (flow <= 0) return;
    this.pourFilter!.frequency.setTargetAtTime(1000 + flow * 1100 + Math.random() * 500, t, 0.03);
    if (!this.ready) return;
    // 乱れた筋の「ごぼっ」
    if (rough > 0.25 && t - this.lastGurgle > 0.05 && Math.random() < rough * 0.35) {
      this.lastGurgle = t;
      const f = 260 + Math.random() * 380;
      this.tone(t, f, 0.12 * rough, 0.05, this.out(0.25, 0.3), 'sine', f * 1.9);
    }
  }

  /** 雫が落ちる「ぽたっ」（水の粒は高さが上がる音になる） */
  drip(size: number) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.002;
    const dest = this.out(0.3, 0.6);
    const f = (1500 - size * 500) * (0.9 + Math.random() * 0.2);
    this.tone(t, f, 0.16, 0.06, dest, 'sine', f * 1.8);
    this.hiss(t, 0.02, 0.05, 'highpass', 4000, 0.7, dest);
  }

  /** 残り 5 秒の時計 */
  tick(last: boolean) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(t, last ? 1320 : 990, 0.14, 0.08, this.out(0, 0.2), 'square');
  }

  /** 始まり・終わりの鐘 */
  bell(start: boolean) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.01;
    const dest = this.out(0, 1);
    const f = start ? 660 : 392;
    this.tone(t, f, 0.3, 2, dest);
    this.tone(t, f * 2.4, 0.12, 1.4, dest);
    this.tone(t, f * 4.1, 0.06, 0.8, dest);
    if (!start) this.tone(t, f / 2, 0.25, 2.4, dest);
  }

  /** ボタンの軽い音 */
  click() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(t, 1400, 0.08, 0.04, this.out(0, 0), 'triangle');
  }

  /** 数字が数え上がる音 */
  count() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(t, 2000 + Math.random() * 300, 0.035, 0.03, this.out(0, 0), 'square');
  }
}
