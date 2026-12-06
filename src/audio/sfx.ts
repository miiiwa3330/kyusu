// 効果音はすべて Web Audio で合成する（録音素材を使わない。docs/design/README.md「音」）
// 揺らぎ（毎回少し違う音）には Math.random を使う。遊びの結果には関わらない

type Kind = 'porcelain' | 'clay';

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

  /** 叩く：澄んだ音（良い）／鈍い音（ひびの疑い） */
  tap(dull: boolean, kind: Kind) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.005;
    const dest = this.out(0, 0.9);
    this.hiss(t, 0.012, 0.5, 'highpass', 3000, 0.7, dest);
    if (dull) {
      const f = 480 + Math.random() * 80;
      this.tone(t, f, 0.5, 0.07, dest);
      this.tone(t, f * 2.1, 0.2, 0.045, dest);
      this.hiss(t, 0.06, 0.35, 'lowpass', 900, 1, dest);
    } else {
      const f = (kind === 'porcelain' ? 1650 : 1180) * (0.94 + Math.random() * 0.12);
      this.tone(t, f, 0.36, 1.1, dest);
      this.tone(t, f * 2.71, 0.17, 0.7, dest);
      this.tone(t, f * 5.15, 0.08, 0.4, dest);
      this.tone(t, f * 8.93, 0.04, 0.22, dest);
    }
  }

  /** 割れる。power は勢い（ラッシュ・名品で大きく） */
  smash(kind: Kind, power = 1) {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.002;
    const pitch = (kind === 'porcelain' ? 1.25 : 1) * (0.88 + Math.random() * 0.24);
    const center = this.out(0, 1);
    // 芯：割れた瞬間の「パキッ」
    this.hiss(t, 0.018, 1.0, 'highpass', 2600, 0.6, center);
    this.hiss(t, 0.05, 0.8, 'bandpass', 4200 * pitch, 1.2, center);
    // 胴の「ガシャ」の低い成分
    this.tone(t, 190, 0.7 * power, 0.14, center, 'sine', 60);
    this.hiss(t, 0.22, 0.6, 'bandpass', 1500 * pitch, 0.7, center, 0.003);
    this.hiss(t + 0.01, 0.35, 0.3, 'highpass', 5000, 0.5, center, 0.01);
    // 陶器の鳴り：最初に密に、そのあとまばらに
    const n = Math.round((14 + Math.random() * 8) * Math.min(1.6, power));
    for (let i = 0; i < n; i++) {
      const early = i < n * 0.65;
      const dt = early ? Math.random() * 0.06 : 0.06 + Math.pow(Math.random(), 1.6) * 0.35;
      const f = (1700 + Math.random() * 3600) * pitch;
      this.tink(t + dt, f, (early ? 0.14 : 0.08) * (0.5 + Math.random()), 0.05 + Math.random() * 0.18, (Math.random() - 0.5) * 1.4);
    }
    if (power > 1.3) {
      // 大物：重い響きを足す
      this.tone(t, 70, 0.6, 0.6, center, 'sine', 40);
      this.hiss(t, 0.9, 0.25, 'lowpass', 600, 0.5, center, 0.01);
    }
  }

  /** 破片が床に当たる（物理から呼ぶ） */
  bounce(speed: number, size: number, x: number) {
    if (!this.ready) return;
    const now = this.ctx!.currentTime;
    if (now - this.lastBounce < 0.018) return;
    this.lastBounce = now;
    const g = Math.min(0.12, 0.02 + speed * 0.012) * (0.6 + Math.min(1, size * 6) * 0.4);
    const f = (5200 - Math.min(1, size * 5) * 2800) * (0.85 + Math.random() * 0.3);
    this.tink(now, f, g, 0.04 + Math.random() * 0.08, x * 0.4);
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

  /** 名品・国宝級を出荷：大当たり */
  jackpot(kokuho: boolean) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.05;
    const dest = this.out(0, 1);
    const chord = kokuho ? [523, 659, 784, 1047, 1319, 1568] : [587, 740, 880, 1175];
    chord.forEach((f, i) => {
      this.tone(t + i * 0.07, f, 0.14, 1.4, dest, 'triangle');
      this.tone(t + i * 0.07, f * 2, 0.05, 1, dest);
    });
    for (let i = 0; i < (kokuho ? 30 : 16); i++) {
      this.tink(t + 0.3 + i * 0.045, 3000 + Math.random() * 3000, 0.05, 0.3, (Math.random() - 0.5) * 1.6);
    }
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
