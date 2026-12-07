// 組み立て：タイトル → カウントダウン → 30 秒の検品 → 結果（ランキング・共有）
import './styles.css';
import { Sfx } from './audio/sfx';
import { DEFAULT_NAME, jstDay, sanitizeName, type RankingPeriod } from './core/api';
import { MASTERWORKS, isPorcelain, kyusuAt, kyusuLabel, type Kyusu } from './core/kyusu';
import { KINDS } from './core/kinds';
import { highlightName, type Action, type RunState, type StepResult } from './core/run';
import { COMBO_STEPS, GRADE_BY_ID, GRADE_RANK, REVEAL_FREEZE_MS } from './core/rules';
import { Session } from './game/session';
import { fetchRanking, startRun, submitScore } from './lib/api';
import { esc, yen } from './lib/format';
import { storage } from './lib/storage';
import * as THREE from 'three';
import { Bench } from './render/bench';
import { whenIdle } from './render/perf';
import { PED_H, Stage } from './render/stage';
import { paintKyusuTexture } from './render/texture';
import { COACH_IDLE_MS, COACH_POUR_UNTIL, COACH_TOUCH_QUIET_MS, Coach } from './ui/coach';
import { Hud } from './ui/hud';
import { BigReveal, climbMs, climbTag, flyMoney, type MoneyKind, type RevealFx } from './ui/reveal';
import { renderShareImage, xIntentUrl } from './ui/share';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const vibrate = (p: number | number[]) => {
  try {
    navigator.vibrate?.(p);
  } catch {
    /* 振動できない端末 */
  }
};

const app = $('#app');
const stage = new Stage($('#stage'));
const bench = new Bench(stage);
const sfx = new Sfx();
const hud = new Hud();
const coach = new Coach();
const reveal = new BigReveal();
sfx.preload();
/** 遊ぶ間の画面の寄せ（px。正で中身が上へ、負で下へ）。急須と台を画面の下寄りに置く */
const PLAY_VIEW_SHIFT = -60;
/** タイトルの急須の位置。題字・自己ベストと「はじめる」の間に置く */
const TITLE_VIEW_SHIFT = -20;
/** 最後に割る・出荷した時刻と、最後に画面に触れた時刻（指の案内を出すかどうか） */
let lastDecisionAt = 0;
let lastTouchAt = 0;

/**
 * 蓋の穴の上の白い指：押さえている間は指を置き、注いでいるのにまだ押さえたことが少ない人には
 * 「もう1本の指で穴を押さえる」と軽く叩いて見せる
 */
const holeEl = $('#hole-finger');
const holeTmp = new THREE.Vector3();
function updateHoleFinger() {
  const p = mode === 'playing' || mode === 'title' ? bench.holeWorld(holeTmp) : null;
  const pressing = bench.holePressed;
  const teach = !pressing && bench.tiltPouring && storage.holeTaught < 3;
  if (!p || (!pressing && !teach)) {
    holeEl.hidden = true;
    return;
  }
  const s = stage.worldToScreen(p);
  const r = app.getBoundingClientRect();
  holeEl.style.left = `${s.x - r.left}px`;
  holeEl.style.top = `${s.y - r.top}px`;
  holeEl.classList.toggle('press', pressing);
  holeEl.classList.toggle('teach', teach);
  holeEl.hidden = false;
}

/**
 * 急須を持ったのにまだ注いでいないとき、蓋の上に「右へ傾けて注ぐ」と、右へ押して見せる白い指を出す。
 * 注ぎ始めたら消す（そこからは穴を押さえる案内に替わる）。毎回の遊びで、最初に注ぐまで出す
 * （端末で数える回数では、一度慣れると二度と出なくなるため。2026-12-07）
 */
const pourHintEl = $('#pour-hint');
let pouredThisRun = false;
function updatePourHint() {
  if (mode === 'playing' && bench.tiltPouring) pouredThisRun = true;
  const show = mode === 'playing' && bench.holding && !bench.tiltPouring && !pouredThisRun;
  const p = show ? bench.holeWorld(holeTmp) : null;
  if (!p) {
    pourHintEl.hidden = true;
    return;
  }
  const s = stage.worldToScreen(p);
  const r = app.getBoundingClientRect();
  pourHintEl.style.left = `${s.x - r.left}px`;
  pourHintEl.style.top = `${s.y - r.top}px`;
  pourHintEl.hidden = false;
}

/** 指の案内を、急須の上に出す */
function showCoach() {
  const p = stage.worldToScreen(new THREE.Vector3(0, PED_H + 0.28, 0));
  const r = app.getBoundingClientRect();
  coach.show(p.x - r.left, p.y - r.top, storage.pourTaught < COACH_POUR_UNTIL);
}

/** 傾けて注ぎ始めた回数を数える（遊んでいる間だけ。注ぐ案内をいつまで出すか） */
let wasPouring = false;
function countPour() {
  const pouring = mode === 'playing' && bench.tiltPouring;
  if (pouring && !wasPouring) storage.pourTaught = storage.pourTaught + 1;
  wasPouring = pouring;
}

sfx.setMuted(storage.muted);
bench.onImpact = (e) => sfx.bounce(e.speed, e.size, e.x);
bench.onPour = (flow, rough) => {
  sfx.pour(flow, rough);
  // 水の筋が 7 以上：注いでいる間、ときどき小さなきらめきの音
  const lv = bench.current?.kyusu.cues.flow ?? 0;
  if (lv >= 7 && flow > 0.3 && Math.random() < 0.06 + 0.04 * (lv - 7)) sfx.glint(lv);
};
// 見た目のきらめきが 7 以上の急須が台に乗ったら音、9・10 は画面のふちも光らせる
bench.onAura = (level) => {
  app.classList.toggle('aura9', level === 9);
  app.classList.toggle('aura10', level >= 10);
  if (level >= 7) sfx.shimmer(level);
};
bench.onDrip = (size) => sfx.drip(size);
bench.onPutDown = () => sfx.land(false);

type Mode = 'title' | 'countdown' | 'playing' | 'result';
let mode: Mode = 'title';
let session: Session | null = null;
let ticket: { token: string; seed: string } | null = null;
let lastRun: { state: RunState; actions: Action[]; snapshot: string | null; day: string } | null = null;
let titleIndex = 0;

const soundKind = (k: Kyusu): 'porcelain' | 'clay' => (isPorcelain(k.kiln) ? 'porcelain' : 'clay');
/** 名品以上（割ったときの演出を大きくする） */
const isRare = (k: Kyusu) => GRADE_RANK[k.grade] >= GRADE_RANK.meihin;

/** 当たりの演出から鳴らす音と振動 */
const fx: RevealFx = {
  upgrade: (s) => sfx.upgrade(s),
  fake: () => sfx.fake(),
  blackout: () => sfx.blackout(),
  heartbeat: () => sfx.heartbeat(),
  charge: (ms) => sfx.charge(ms),
  coin: () => sfx.coin(),
  jackpot: (r) => sfx.jackpot(r),
  vibrate,
  shake: (a) => stage.shake(a),
  flash: (st, c) => hud.flash(st, c),
};

/**
 * 出荷したとき売上へ飛ばすお金：等級ごとの小判・札・札束の数（不良品・並品 … 幻）。
 * 高い等級ほど札と札束が増える（2026-12-07 オーナー指定で札と札束を足した。数は AI の仮）
 */
const MONEY_BY_TIER: readonly Partial<Record<MoneyKind, number>>[] = [
  {},
  {},
  { coin: 1 },
  { coin: 3, bill: 1 },
  { coin: 5, bill: 3 },
  { coin: 6, bill: 6, bundle: 1 },
  { coin: 8, bill: 8, bundle: 3 },
  { coin: 10, bill: 12, bundle: 6 },
  { coin: 12, bill: 16, bundle: 12 },
];

/** 台の上の急須の画面の位置（小判の飛び出す所） */
function kyusuScreenPos() {
  return stage.worldToScreen(new THREE.Vector3(0, PED_H + 0.25, 0));
}

function moneyTo(counts: Partial<Record<MoneyKind, number>>) {
  if (!Object.values(counts).some((n) => n > 0)) return;
  let coins = 0;
  let bills = 0;
  flyMoney(app, kyusuScreenPos(), hud.scoreTarget, counts, (kind) => {
    // 届いた音は数を間引く（重なりすぎないように）
    if (kind === 'coin' && coins++ % 2 === 0) sfx.coin();
    else if (kind === 'bill' && bills++ % 2 === 0) sfx.bill();
    else if (kind === 'bundle') {
      sfx.bundle();
      hud.bumpScore();
    }
  });
}

function show(id: string | null) {
  for (const s of ['#title', '#result', '#ranking', '#share']) $(s).hidden = s !== id;
}

function setPlaying(on: boolean) {
  $('#hud').hidden = !on && mode !== 'result';
  $('#controls').hidden = !on;
  app.classList.toggle('playing', on);
}

// ───── タイトル ─────
function enterTitle() {
  mode = 'title';
  session?.abort();
  session = null;
  app.classList.remove('rush', 'playing', 'fever');
  reveal.cancel();
  $('#hud').hidden = true;
  $('#controls').hidden = true;
  $('#combo').hidden = true;
  hud.clearBanner();
  bench.reset();
  stage.setViewShift(TITLE_VIEW_SHIFT);
  presentTitleKyusu();
  const best = storage.best;
  $('#best').hidden = best <= 0;
  $('#best b').textContent = `${yen(best)}円`;
  show('#title');
}

function presentTitleKyusu() {
  // タイトルでは、良い品だけを順に見せる
  let k: Kyusu;
  do k = kyusuAt('title', titleIndex++);
  while (k.grade === 'defect' || k.rush);
  bench.present(k, 450, 'slide');
}

// ───── 遊ぶ ─────
async function startGame() {
  if (mode === 'countdown' || mode === 'playing') return;
  sfx.unlock();
  sfx.click();
  mode = 'countdown';
  show(null);
  bench.reset();
  hud.reset();
  stage.setViewShift(PLAY_VIEW_SHIFT);
  app.classList.remove('rush', 'fever');
  $('#hud').hidden = false;
  $('#controls').hidden = false;
  app.classList.add('playing');
  $('#hint').style.opacity = storage.plays < 3 ? '1' : '0';

  const ticketP = startRun();
  for (const n of ['3', '2', '1']) {
    hud.banner(n, '', 520);
    sfx.tick(false);
    await sleep(650);
    if (mode !== 'countdown') return;
  }
  const t = await Promise.race([ticketP, sleep(1200).then(() => null)]);
  if (mode !== 'countdown') return;
  ticket = t;
  let seed = t?.seed ?? `local-${Math.random().toString(16).slice(2, 10)}`;
  // 開発の確かめ用：?seed= で急須の並びを決める（ランキングには載せない）。本番のビルドには入らない
  if (import.meta.env.DEV) {
    const forced = new URLSearchParams(location.search).get('seed');
    if (forced) {
      seed = forced;
      ticket = null;
    }
  }
  hud.banner('はじめ！', '', 500);
  lastDecisionAt = lastTouchAt = performance.now();
  pouredThisRun = false;
  showCoach();
  sfx.bell(true);
  mode = 'playing';
  setPlaying(true);
  session = new Session(seed, { present: onPresent, decided: onDecided, end: onEnd });
  session.start();
}

function onPresent(k: Kyusu, enterMs: number, rushStart: boolean) {
  bench.present(k, enterMs, k.rush ? 'drop' : 'slide');
  // 次の急須の形を、手の空いたときに作っておく
  if (session) bench.prepare(kyusuAt(session.seed, k.index + 1));
  setTimeout(() => sfx.land(k.cues.lidTilt !== 0), enterMs);
  if (rushStart) playRushStart();
  else if (!k.rush) app.classList.remove('rush');
}

/** B品の山が始まった */
function playRushStart() {
  sfx.rush();
  hud.banner('B品の山！<small>ぜんぶ割っていい</small>', 'rush', 900);
  app.classList.add('rush');
  vibrate([20, 40, 20]);
}

/**
 * 判定の演出が使う、遊びの進行の口。遊んでいる間は session につなぐ。
 * 開発用の図鑑（src/dev/catalog.ts）は、遊ばずに演出だけを見せるため、仮のものを渡す
 */
interface FxHost {
  /** いまの売上 */
  score(): number;
  /** 大当たりの演出のあいだ、時計を止める・動かす */
  freeze(ms: number): void;
  unfreeze(): void;
  frozen(): boolean;
  /** 演出が終わったときに、札と売上を出してよいか */
  live(): boolean;
}

const playHost: FxHost = {
  score: () => session?.state.score ?? 0,
  freeze: (ms) => session?.freeze(ms),
  unfreeze: () => session?.unfreeze(),
  frozen: () => !!session?.frozen,
  live: () => mode === 'playing' && !!session,
};

function onDecided(r: StepResult) {
  playDecision(r, playHost);
  if (session!.index >= 3) $('#hint').style.opacity = '0';
}

/** 判定したあとの演出（割れる・出荷・札・小判・当たり・コンボ・フィーバー） */
function playDecision(r: StepResult, h: FxHost) {
  const k = r.kyusu;
  const grade = GRADE_BY_ID[k.grade];
  const tier = GRADE_RANK[k.grade];
  if (r.decision === 'smash') {
    const rare = isRare(k);
    const flick = throwAim;
    throwAim = null;
    const base = k.rush ? 1.15 : rare ? 1.7 : r.combo >= 10 ? 1.15 : 1;
    // 強く払うほど激しく割れる
    const power = Math.min(1.9, base * (flick?.power ?? 1));
    bench.smash({
      power,
      fast: k.rush,
      aim: flick ?? undefined,
      onHit: () => {
        sfx.smash(soundKind(k), power);
        stage.hitStop(rare ? 110 : k.rush ? 25 : 50);
        stage.shake(rare ? 0.24 : 0.1 * power);
        hud.flash(rare ? 0.8 : 0.32);
        vibrate(rare ? [30, 40, 80] : 15);
        if (r.outcome === 'smash-good') {
          if (rare) {
            stage.slowMo(0.25, 900);
            hud.banner(`${grade.name}を割った…<small>${esc(k.master ? `${kyusuLabel(k)} ` : '')}${yen(k.value)}円</small>`, 'sad', 1700);
            sfx.oops(true);
          } else sfx.oops(false);
        } else if (!k.rush && r.correct) moneyTo({ coin: 2 });
      },
    });
  } else {
    // 絶品以上は、遊びの時計を止めて画面いっぱいに見せる（そのあいだ急須は台の上で回る）
    const freeze = r.outcome === 'ship-good' ? (REVEAL_FREEZE_MS[k.grade] ?? 0) : 0;
    if (freeze) h.freeze(freeze);
    bench.ship(freeze);
    sfx.ship(r.correct, r.combo);
    if (r.outcome === 'ship-defect') {
      sfx.claim();
      hud.flash(0.35, '#ff5a3a');
      stage.shake(0.05);
      vibrate([40, 30, 40]);
    } else if (freeze) {
      coach.hide();
      // 札と売上は、演出が終わってから出す（うしろに透けて、先に額が見えてしまわないように）
      void reveal.play(k, r.delta, r.mul, fx).then(() => {
        h.unfreeze();
        bench.endShowcase();
        if (!h.live()) return;
        hud.addTag(r);
        hud.setScore(h.score(), r.delta);
        moneyTo(MONEY_BY_TIER[tier] ?? {});
      });
    } else {
      // 逸品・名品：止めずに、短く大きく
      if (tier >= GRADE_RANK.ippin) {
        const big = tier >= GRADE_RANK.meihin;
        setTimeout(() => {
          sfx.jackpot(tier);
          hud.banner(`${grade.name}！<small>${yen(r.delta)}円</small>`, `g${tier}`, big ? 1500 : 1000);
          hud.flash(big ? 0.45 : 0.3, big ? '#ffd27a' : '#ff9a7a');
          stage.shake(big ? 0.12 : 0.06);
          vibrate(big ? [20, 30, 20, 30, 60] : [20, 30, 40]);
        }, climbMs(tier) + 60);
      }
      moneyTo(MONEY_BY_TIER[tier] ?? {});
    }
  }
  if (!reveal.active) {
    const tag = hud.addTag(r);
    if (r.outcome === 'ship-good') {
      void climbTag(tag, tier, fx);
      // 売上の数字は、札が上がりきってから動かす
      // （そのあいだに次を判定しても数字が戻らないよう、その時点の売上を出す）
      setTimeout(() => h.live() && hud.setScore(h.score(), r.delta), climbMs(tier));
    } else hud.setScore(h.score(), r.delta);
  }
  hud.setCombo(r.combo, r.mul);
  // フィーバー（売上 ×3）に入った・抜けた
  const fever = r.mul >= 3;
  if (fever && !app.classList.contains('fever')) {
    sfx.fever();
    if (!reveal.active && !h.frozen()) hud.banner('フィーバー！<small>売上 ×3</small>', 'g5', 900);
  }
  app.classList.toggle('fever', fever);
  const step = COMBO_STEPS.findIndex((st) => st.at === r.combo && st.at > 0);
  if (r.correct && step > 0) {
    sfx.comboUp(step);
    if (tier < GRADE_RANK.ippin && !fever) hud.banner(`${r.combo}コンボ<small>売上 ×${r.mul}</small>`, '', 600);
  }
}

async function onEnd(state: RunState, actions: Action[]) {
  mode = 'result';
  app.classList.remove('rush', 'fever');
  $('#controls').hidden = true;
  $('#combo').hidden = true;
  hud.banner('そこまで！', '', 1100);
  sfx.bell(false);
  storage.plays = storage.plays + 1;
  await sleep(1300);
  const snapshot = (() => {
    try {
      return stage.snapshot();
    } catch {
      return null;
    }
  })();
  lastRun = { state, actions, snapshot, day: jstDay(Date.now()) };
  showResult(state);
}

// ───── 結果 ─────
function showResult(s: RunState) {
  app.classList.remove('playing');
  $('#hud').hidden = true;
  show('#result');
  const accuracy = s.inspected ? Math.round((s.correct / s.inspected) * 100) : 0;
  $('#r-inspected').textContent = String(s.inspected);
  $('#r-accuracy').textContent = String(accuracy);
  $('#r-combo').textContent = String(s.maxCombo);
  $('#r-smashed').textContent = String(s.smashed);
  $('#r-claims').textContent = String(s.claims);
  const isBest = s.score > storage.best;
  if (isBest) storage.best = s.score;
  $('#r-newbest').hidden = !isBest || s.score <= 0;

  // 売上を数え上げる
  const el = $('#r-score');
  const t0 = performance.now();
  const dur = 900;
  const tick = () => {
    const k = Math.min(1, (performance.now() - t0) / dur);
    el.textContent = yen(s.score * (1 - Math.pow(1 - k, 3)));
    if (k < 1) {
      sfx.count();
      setTimeout(tick, 45);
    }
  };
  tick();

  const b = s.bestShipped;
  $('#r-best').innerHTML = b
    ? `<span class="h-title">いちばんの出荷</span><span class="h-value">${yen(b.value)}円</span><span class="${GRADE_RANK[b.grade] >= GRADE_RANK.meihin ? 'grade' : ''}">${GRADE_BY_ID[b.grade].name}</span> ${esc(highlightName(b))}`
    : '';
  const w = s.bestSmashed;
  $('#r-wasted').innerHTML =
    w && s.wastedValue > 0
      ? `<span class="h-title">割ってしまった良品 ${s.wasted}個</span><span class="h-value">${yen(s.wastedValue)}円</span>いちばんは ${GRADE_BY_ID[w.grade].name}・${esc(highlightName(w))}<span class="nowrap">（${yen(w.value)}円）</span>`
      : '';
  // 名のある急須（銘・名工の作）を、会った順にすべて出す
  const named = $('#r-named');
  named.hidden = s.named.length === 0;
  named.innerHTML = s.named.length
    ? `<p>名のある急須 ${s.named.length}点</p><ul>${s.named
        .map(
          (n) =>
            `<li class="g${GRADE_RANK[n.grade]}${n.shipped ? '' : ' broke'}"><b>${GRADE_BY_ID[n.grade].name}</b><span class="n">${esc(highlightName(n))}</span><span class="v num">${yen(n.value)}円</span><span class="s">${n.shipped ? '出荷' : '割った'}</span></li>`,
        )
        .join('')}</ul>`
    : '';
  void submitFlow(s);
}

async function submitFlow(s: RunState) {
  const box = $('#r-rank');
  if (!ticket || !lastRun) {
    box.innerHTML = 'オフラインで遊んだので、この回はランキングに載らない';
    return;
  }
  if (s.score <= 0) {
    box.innerHTML = '0円以下の回はランキングに載らない';
    return;
  }
  if (storage.name) {
    await submit(storage.name);
    return;
  }
  box.innerHTML = `<form id="name-form"><input id="r-name" maxlength="12" placeholder="${DEFAULT_NAME}" autocomplete="off" enterkeyhint="send" /><button type="submit">載せる</button></form>`;
  $('#name-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = sanitizeName($<HTMLInputElement>('#r-name').value);
    storage.name = name;
    void submit(name);
  });
}

async function submit(name: string) {
  const box = $('#r-rank');
  const run = lastRun;
  const tk = ticket;
  if (!run || !tk) return;
  box.innerHTML = 'ランキングに載せています…';
  const res = await submitScore({ token: tk.token, name, actions: run.actions });
  ticket = null;
  if (res.accepted) {
    box.innerHTML = `<span class="ranks">今日 <b>${res.rankToday}</b>位　歴代 <b>${res.rankAll}</b>位</span><span class="sub">${esc(name)} の名前で載せた（名前はランキングの画面で変えられる）</span>`;
  } else {
    box.innerHTML = `ランキングに載せられなかった<span class="sub">${esc(res.reason ?? '')}</span>`;
  }
}

// ───── ランキング ─────
let rankPeriod: RankingPeriod = 'today';
async function openRanking(period: RankingPeriod = rankPeriod) {
  rankPeriod = period;
  sfx.click();
  $('#ranking').hidden = false;
  for (const b of document.querySelectorAll<HTMLButtonElement>('#ranking [data-period]')) {
    b.setAttribute('aria-selected', String(b.dataset.period === period));
  }
  $<HTMLInputElement>('#name-input').value = storage.name ?? '';
  const list = $('#rank-list');
  list.innerHTML = '<li class="empty">読み込み中…</li>';
  const res = await fetchRanking(period);
  if (rankPeriod !== period) return;
  if (!res) {
    list.innerHTML = '<li class="empty">ランキングを読み込めなかった</li>';
    return;
  }
  if (!res.entries.length) {
    list.innerHTML = `<li class="empty">${period === 'today' ? '今日はまだ誰も載っていない' : 'まだ誰も載っていない'}</li>`;
    return;
  }
  const me = storage.name;
  list.innerHTML = res.entries
    .map(
      (e) =>
        `<li class="${e.name === me ? 'me' : ''}"><span class="r">${e.rank}</span><span class="n">${esc(e.name)}</span><span class="s">${yen(e.score)}円</span><span class="d">${e.inspected}個・最大${e.maxCombo}コンボ${e.best ? `・${esc(e.best)}` : ''}</span></li>`,
    )
    .join('');
}

// ───── 共有 ─────
let shareUrl: string | null = null;
async function openShare() {
  if (!lastRun) return;
  sfx.click();
  $('#share').hidden = false;
  const img = $<HTMLImageElement>('#share-img');
  img.removeAttribute('src');
  const url = location.origin + '/';
  $<HTMLAnchorElement>('#btn-x').href = xIntentUrl(lastRun.state, url);
  const blob = await renderShareImage(lastRun.state, lastRun.snapshot, lastRun.day);
  if (shareUrl) URL.revokeObjectURL(shareUrl);
  shareUrl = URL.createObjectURL(blob);
  img.src = shareUrl;
  const file = new File([blob], 'kyusu-kantei.png', { type: 'image/png' });
  const native = $<HTMLButtonElement>('#btn-native-share');
  native.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  native.onclick = () => {
    void navigator.share({ files: [file], text: '#急須鑑定', url }).catch(() => undefined);
  };
}

// ───── 入力 ─────
function decide(d: 'smash' | 'ship') {
  if (mode !== 'playing' || !session) return;
  // 持っている急須は、その場で手を離して判定する
  endHold();
  coach.hide();
  lastDecisionAt = performance.now();
  session.decide(d);
}

function tapKyusu() {
  sfx.unlock();
  let k: Kyusu | null = null;
  if (mode === 'playing') k = session?.current ?? null;
  else if (mode === 'title') k = bench.current?.kyusu ?? null;
  if (!k || !bench.current) return;
  const ring = k.cues.dull ? 0 : k.cues.ring;
  sfx.tap(k.cues.dull, soundKind(k), ring);
  bench.tap();
  hud.onomatopoeia(k.cues.dull, ring);
  ringFx(ring);
}

/**
 * 響きの上の段階の演出（2026-12-07 オーナー指定「えげつなく」）：波紋の輪、7 から画面の揺れ、8 から振動、
 * 9 から台を照らす光が一瞬強くなる。画面全体の点滅はしない
 */
function ringFx(ring: number) {
  if (ring < 2) return;
  const p = kyusuScreenPos();
  const r = app.getBoundingClientRect();
  hud.ringWaves(p.x - r.left, p.y - r.top, ring);
  if (ring >= 7) stage.shake(0.02 * (ring - 6));
  if (ring >= 8) vibrate(ring >= 10 ? [30, 40, 30, 40, 90] : [20, 40, 40]);
  if (ring >= 9) bench.flare(ring >= 10 ? 4 : 2.5);
}

// 画面：タップで叩く。指を置いたまま動かすと急須を持ち、注ぎ口の側（右）へ押すと傾いて注げる。
// 上（奥）へ勢いよく払って離すと奥の壁へ投げて割る。下（手前）へ払って離すと出荷
let holdPointer: number | null = null;
let down: { id: number; x: number; y: number } | null = null;
/** 直近の指の動き（払った速さを測る） */
let trail: { t: number; x: number; y: number }[] = [];
/** 投げた向きと強さ（割る演出に渡す） */
let throwAim: { x: number; y: number; power: number } | null = null;
/** 払ったと見なす速さ（px/ms、上か下向き）と、動かした長さ（px） */
const FLICK_SPEED = 0.6;
const FLICK_DIST = 40;

type Flick = { dir: 'up' | 'down'; x: number; y: number; power: number };
function flickOf(e: PointerEvent): Flick | null {
  if (!down) return null;
  const now = e.timeStamp;
  const recent = trail.filter((p) => now - p.t < 100);
  const first = recent[0];
  if (!first || now - first.t < 8) return null;
  const vx = (e.clientX - first.x) / (now - first.t);
  const vy = (e.clientY - first.y) / (now - first.t);
  // 縦の動きが横より大きいときだけ
  if (Math.abs(vy) < FLICK_SPEED || Math.abs(vy) < Math.abs(vx) * 0.8) return null;
  if (vy > 0) return e.clientY - down.y >= FLICK_DIST ? { dir: 'down', x: 0, y: 0, power: 1 } : null;
  const up = -vy;
  if (down.y - e.clientY < FLICK_DIST) return null;
  return {
    dir: 'up',
    x: Math.max(-1, Math.min(1, vx / up)),
    y: Math.max(-1, Math.min(1, (up - 1.2) / 1.2)),
    power: Math.max(0.9, Math.min(1.45, 0.9 + (up - 0.6) * 0.3)),
  };
}
/** 2 本目の指（蓋の穴を押さえている指） */
let holePointer: number | null = null;
function pressHole(on: boolean) {
  const was = bench.holePressed;
  bench.pressHole(on);
  if (bench.holePressed && !was) storage.holeTaught = storage.holeTaught + 1;
}
/** 手を離す。判定したときは、指が画面に残っていても次の急須を持たない */
function endHold() {
  holdPointer = null;
  holePointer = null;
  down = null;
  bench.release();
}
{
  const surface = $('#stage');
  const canHold = () => mode === 'playing' || mode === 'title';
  surface.addEventListener('pointerdown', (e) => {
    coach.hide();
    lastTouchAt = performance.now();
    if (down) {
      // 急須を持っているときの 2 本目の指：蓋の穴を押さえる
      if (holdPointer !== null && holePointer === null && e.pointerId !== down.id) {
        holePointer = e.pointerId;
        surface.setPointerCapture(e.pointerId);
        pressHole(true);
      }
      return;
    }
    down = { id: e.pointerId, x: e.clientX, y: e.clientY };
    trail = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }];
    surface.setPointerCapture(e.pointerId);
  });
  surface.addEventListener('pointermove', (e) => {
    if (!down || e.pointerId !== down.id) return;
    trail.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    if (trail.length > 12) trail.shift();
    if (holdPointer === null) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10 || !canHold()) return;
      sfx.unlock();
      if (!bench.grab(down.x, down.y)) return;
      holdPointer = e.pointerId;
      if (mode === 'playing') $('#hint').style.opacity = '0';
    }
    if (holdPointer === e.pointerId) bench.drag(e.clientX, e.clientY);
  });
  const up = (e: PointerEvent) => {
    lastTouchAt = performance.now();
    if (e.pointerId === holePointer) {
      holePointer = null;
      pressHole(false);
      return;
    }
    if (!down || e.pointerId !== down.id) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const flick = e.type === 'pointerup' && mode === 'playing' ? flickOf(e) : null;
    down = null;
    if (flick && session?.current) {
      if (flick.dir === 'up') {
        throwAim = flick;
        decide('smash');
      } else decide('ship');
      return;
    }
    if (holdPointer === e.pointerId) {
      endHold();
      return;
    }
    if (e.type === 'pointerup' && moved < 14) tapKyusu();
  };
  surface.addEventListener('pointerup', up);
  surface.addEventListener('pointercancel', up);
}

window.addEventListener('keydown', (e) => {
  if (e.repeat || (e.target as HTMLElement).tagName === 'INPUT') return;
  if (['ArrowLeft', 'KeyA', 'KeyJ'].includes(e.code)) decide('smash');
  else if (['ArrowRight', 'KeyD', 'KeyL'].includes(e.code)) decide('ship');
  else if (e.code === 'Space') {
    e.preventDefault();
    tapKyusu();
  } else if (['ArrowUp', 'KeyW', 'KeyI'].includes(e.code) && (mode === 'playing' || mode === 'title')) {
    e.preventDefault();
    sfx.unlock();
    bench.pourByKey(true);
  } else if (e.code === 'Enter' && (mode === 'title' || (mode === 'result' && $('#ranking').hidden && $('#share').hidden))) {
    void startGame();
  }
});

window.addEventListener('keyup', (e) => {
  if (['ArrowUp', 'KeyW', 'KeyI'].includes(e.code)) bench.pourByKey(false);
  if (e.key === 'Shift') pressHole(false);
});
// PC：Shift を押している間、蓋の穴を押さえる
window.addEventListener('keydown', (e) => {
  if (e.key === 'Shift' && !e.repeat) pressHole(true);
});

$('#btn-start').addEventListener('click', () => void startGame());
$('#btn-retry').addEventListener('click', () => void startGame());
$('#btn-home').addEventListener('click', () => {
  sfx.click();
  enterTitle();

// 最初の 1 回だけ重い描画（B品の札の文字など）を、タイトルの間に済ませておく（遊んでいる途中で一瞬止まらないように）
whenIdle(() => {
  for (let i = 0; i < 200; i++) {
    const k = kyusuAt('warm', i);
    if (k.rush) {
      paintKyusuTexture(k);
      break;
    }
  }
});
});
$('#btn-ranking').addEventListener('click', () => {
  sfx.unlock();
  void openRanking('today');
});
$('#btn-result-ranking').addEventListener('click', () => void openRanking('today'));
$('#btn-share').addEventListener('click', () => void openShare());
for (const b of document.querySelectorAll<HTMLButtonElement>('#ranking [data-period]')) {
  b.addEventListener('click', () => void openRanking(b.dataset.period as RankingPeriod));
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-close]')) {
  b.addEventListener('click', () => {
    sfx.click();
    b.closest<HTMLElement>('.screen')!.hidden = true;
  });
}
$<HTMLInputElement>('#name-input').addEventListener('change', (e) => {
  const v = (e.target as HTMLInputElement).value;
  const name = sanitizeName(v);
  storage.name = name;
  (e.target as HTMLInputElement).value = name;
});

const muteBtn = $('#mute');
const syncMute = () => muteBtn.classList.toggle('off', sfx.isMuted);
muteBtn.addEventListener('click', () => {
  sfx.unlock();
  sfx.setMuted(!sfx.isMuted);
  storage.muted = sfx.isMuted;
  syncMute();
  sfx.click();
});
syncMute();

// ───── 毎フレーム ─────
let lastFrame = performance.now();
stage.onUpdate(() => {
  const now = performance.now();
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;
  hud.update(dt);
  updateHoleFinger();
  countPour();
  updatePourHint();
  if (mode !== 'playing') coach.hide();
  else if (!coach.shown && !down && !bench.holding && bench.current) {
    // しばらく割る・出荷がなく、画面にも触れていなければ、指で操作を見せる
    if (now - lastDecisionAt > COACH_IDLE_MS && now - lastTouchAt > COACH_TOUCH_QUIET_MS) showCoach();
  }
  if (mode === 'playing' && session) {
    session.update();
    const remaining = session.remainingMs;
    if (hud.setTime(remaining) && remaining > 0 && remaining <= 5000) sfx.tick(remaining <= 1000);
  }
});

// タイトルの急須は、ときどき入れ替える
let holdTitle = false;
setInterval(() => {
  if (mode !== 'title' || !$('#ranking').hidden || holdTitle || bench.holding) return;
  bench.ship();
  setTimeout(() => mode === 'title' && presentTitleKyusu(), 260);
}, 4200);

enterTitle();

// 開発の確かめ用（tools/shots が時間を止めて撮るため）。本番のビルドには入らない
if (import.meta.env.DEV) (window as unknown as { __kyusu: unknown }).__kyusu = {
    stage,
    bench,
    hud,
    sfx,
    kyusuAt,
    holdTitle: () => (holdTitle = true),
    // 撮影の道具（tools/shots/kinds.mjs）が使う：型・名工の作の見本を作り、注ぎ口を決まった向きにする
    kindIds: () => KINDS.map((x) => x.id),
    masterIds: () => MASTERWORKS.map((m) => m.id),
    label: kyusuLabel,
    sampleKind: (id: string): Kyusu => {
      for (let i = 0; ; i++) {
        const k = kyusuAt('shot', i);
        if (k.kind === id && k.grade !== 'defect' && !k.master) return k;
      }
    },
    sampleMaster: (id: string): Kyusu => {
      const m = MASTERWORKS.find((x) => x.id === id)!;
      let base = kyusuAt('shot', 0);
      for (let i = 1; base.grade === 'defect'; i++) base = kyusuAt('shot', i);
      return {
        ...base,
        index: 2_000_000 + MASTERWORKS.indexOf(m),
        grade: m.grade,
        kiln: m.kiln,
        kind: null,
        clayName: m.clay.name,
        master: m.id,
        look: { ...base.look, form: m.id, pattern: 'plain', color: m.clay.color, gloss: m.gloss, width: 1, height: 1, spoutLength: 1 },
      };
    },
    faceSpout: (y: number) => {
      if (bench.current) bench.current.spin.rotation.y = y;
    },
  };

// 開発用の図鑑：http://localhost:5173/?catalog で、評価項目・急須の種類・演出を一覧から見る。本番のビルドには入らない
if (import.meta.env.DEV && new URLSearchParams(location.search).has('catalog')) {
  void import('./dev/catalog').then(({ openCatalog }) => {
    holdTitle = true;
    show(null);
    openCatalog({ app, stage, bench, hud, sfx, playDecision, playRushStart, tap: tapKyusu, pressHole });
  });
}
