// 遊んでいる間の表示：売上・残り時間・コンボ・鑑定札・中央の大きな文字・叩いた音の文字・光
import { kyusuLabel } from '../core/kyusu';
import type { StepResult } from '../core/run';
import { DEFECTS, GRADE_BY_ID, GRADE_RANK, ROUND_MS } from '../core/rules';
import { esc, signedYen, yen } from '../lib/format';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

/** 響きの段階ごとの文字（6 から長さは同じで、大きさ・光・残響で上げる） */
const RING_WORDS = ['キーン', 'キィーン', 'キィーーン', 'キィィーーン', 'キィィーーーン', 'キィィィーーーン'];
const ringWord = (ring: number) => RING_WORDS[Math.min(ring, RING_WORDS.length - 1)]!;
const defectName = (id: string | null) => DEFECTS.find((d) => d.id === id)?.name ?? '不良';

export class Hud {
  private scoreEl = $('#score');
  private moneyEl = $('.hud-money');
  private timeEl = $('#time');
  private timeWrap = $('.hud-time');
  private bar = $<HTMLElement>('#timebar i');
  private comboEl = $('#combo');
  private tags = $('#tags');
  private bannerEl = $('#banner');
  private bubble = $('#bubble');
  private flashEl = $('#flash');
  private shown = 0;
  private target = 0;
  private lastSec = -1;

  reset() {
    this.shown = 0;
    this.target = 0;
    this.scoreEl.textContent = '0';
    this.tags.innerHTML = '';
    this.bannerEl.innerHTML = '';
    this.setCombo(0, 1);
    this.setTime(ROUND_MS);
    this.lastSec = -1;
  }

  setScore(score: number, delta: number) {
    this.target = score;
    this.moneyEl.classList.remove('bump', 'minus', 'thud');
    void this.moneyEl.offsetWidth;
    if (delta > 0) this.moneyEl.classList.add('bump');
    if (delta < 0) this.moneyEl.classList.add('minus');
  }

  /** 札束が売上に届いたとき、数字をどすんと弾ませる */
  bumpScore() {
    this.moneyEl.classList.remove('thud');
    void this.moneyEl.offsetWidth;
    this.moneyEl.classList.add('thud');
  }

  /** 毎フレーム：数字を目標へ近づける */
  update(dt: number) {
    if (this.shown !== this.target) {
      const diff = this.target - this.shown;
      const step = Math.sign(diff) * Math.max(1, Math.abs(diff) * Math.min(1, dt * 14));
      this.shown = Math.abs(step) >= Math.abs(diff) ? this.target : this.shown + step;
      this.scoreEl.textContent = yen(this.shown);
    }
  }

  /** 秒が変わったら true（時計の音のため） */
  setTime(remainingMs: number): boolean {
    const sec = Math.ceil(remainingMs / 1000);
    this.bar.style.transform = `scaleX(${remainingMs / ROUND_MS})`;
    if (sec === this.lastSec) return false;
    this.lastSec = sec;
    this.timeEl.textContent = String(sec);
    this.timeWrap.classList.toggle('hurry', sec <= 10);
    return true;
  }

  setCombo(combo: number, mul: number) {
    const el = this.comboEl;
    el.hidden = combo < 2;
    el.querySelector('b')!.textContent = String(combo);
    el.querySelector('em')!.textContent = `×${mul}`;
    el.classList.toggle('hot', mul > 1);
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  /**
   * 鑑定札を出す。良品の出荷は、並品の色で出して返す（呼んだ側が climbTag で色を上げていく）
   */
  addTag(r: StepResult): HTMLElement {
    const k = r.kyusu;
    const grade = GRADE_BY_ID[k.grade];
    const tier = GRADE_RANK[k.grade];
    const name = k.mei ? `銘「${k.mei}」 ${kyusuLabel(k)}` : kyusuLabel(k);
    let cls: string;
    let stamp: string;
    let amount: string;
    let label: string;
    const mul = r.mul > 1 ? `<small>×${r.mul}</small>` : '';
    switch (r.outcome) {
      case 'smash-defect':
        cls = 'defect';
        stamp = k.rush ? 'B品' : '不良';
        amount = `<small>割り賞${r.mul > 1 ? ` ×${r.mul}` : ''}</small>${signedYen(r.delta)}`;
        label = k.rush ? 'まとめて叩き割る' : `${defectName(k.defect)}があった`;
        break;
      case 'ship-good':
        // 色は並品から始めて、climbTag で上げる（大当たりは画面いっぱいの演出のうしろで最後の色に）
        cls = tier >= 6 ? `good g${tier}` : 'good g1';
        stamp = grade.name;
        amount = `${mul}${signedYen(r.delta)}`;
        label = name;
        break;
      case 'ship-defect':
        cls = 'bad';
        stamp = 'クレーム';
        amount = signedYen(r.delta);
        label = `${defectName(k.defect)}を出荷した`;
        break;
      default:
        cls = `wasted g${tier}`;
        stamp = grade.name;
        amount = `<small>もったいない</small>${signedYen(r.delta)}`;
        label = `${yen(k.value)}円の${name}を割った`;
    }
    const el = document.createElement('div');
    el.className = `tag ${cls}`;
    el.innerHTML = `<span class="stamp">${esc(stamp)}</span><span class="amount">${amount}</span><span class="label">${esc(label)}</span>`;
    this.tags.prepend(el);
    // 3 枚より多くは出さない
    while (this.tags.children.length > 3) this.tags.lastElementChild!.remove();
    const life = tier >= 4 || r.outcome === 'ship-defect' ? 2400 : tier >= 3 ? 1700 : 1300;
    setTimeout(() => el.classList.add('out'), life);
    setTimeout(() => el.remove(), life + 320);
    return el;
  }

  /** 売上の数字の位置（小判の行き先） */
  get scoreTarget(): HTMLElement {
    return this.scoreEl;
  }

  /** 中央の大きな文字。ms 後に消える（0 なら消さない） */
  banner(html: string, cls = '', ms = 900) {
    const el = document.createElement('div');
    el.className = `banner ${cls}`;
    el.innerHTML = html;
    this.bannerEl.innerHTML = '';
    this.bannerEl.appendChild(el);
    if (ms > 0) {
      setTimeout(() => el.classList.add('out'), ms);
      setTimeout(() => el.remove(), ms + 260);
    }
  }

  clearBanner() {
    this.bannerEl.innerHTML = '';
  }

  /**
   * 叩いた音の文字。響きの段階（0〜10）が上がるほど、大きく・金色に・長く残る（音を消していても分かるように）。
   * 7 からは同じ文字が残響のように遅れて重なり、10 は虹色に流れる
   */
  onomatopoeia(dull: boolean, ring = 0) {
    const ms = dull ? 800 : 800 + 260 * ring;
    const make = (cls: string, delay: number, dx: number, dy: number) => {
      const el = document.createElement('div');
      el.className = `onomato ${cls}`;
      el.textContent = dull ? 'コツッ' : ringWord(ring);
      el.style.left = `${dx}px`;
      el.style.top = `${dy}px`;
      el.style.animationDuration = `${ms}ms`;
      el.style.animationDelay = `${delay}ms`;
      this.bubble.appendChild(el);
      setTimeout(() => el.remove(), ms + delay + 20);
    };
    const x = (Math.random() - 0.5) * (ring >= 7 ? 16 : 60);
    make(dull ? 'dull' : `clear ring${ring}`, 0, x, 0);
    // 残響：同じ場所から、少しずつ遅れて大きく広がりながら薄れていく
    for (let i = 1; !dull && i <= ring - 6; i++) make(`clear ring${ring} echo`, i * 180, x, 0);
  }

  /** 響きの波紋：急須から輪が広がる。段階が上がるほど輪が多く・大きく・金色に（10 は虹色） */
  ringWaves(x: number, y: number, ring: number) {
    const n = ring >= 2 ? Math.ceil(ring / 2) : 0;
    const host = this.bubble.parentElement ?? document.body;
    for (let i = 0; i < n; i++) {
      const el = document.createElement('div');
      el.className = `ring-wave rw${ring}`;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      const dur = 900 + ring * 110;
      el.style.setProperty('--rw-scale', String(1.6 + ring * 0.45));
      el.style.animationDuration = `${dur}ms`;
      el.style.animationDelay = `${i * 150}ms`;
      host.appendChild(el);
      setTimeout(() => el.remove(), dur + i * 150 + 30);
    }
  }

  flash(strength: number, color = '#fff6e8') {
    const f = this.flashEl;
    f.style.background = color;
    f.animate([{ opacity: strength }, { opacity: 0 }], { duration: 220 + strength * 200, easing: 'ease-out' });
  }
}
