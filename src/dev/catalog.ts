// 開発用の図鑑：評価項目（悪いところ・良いところ）・急須の種類・演出の種類を一覧から選んで、
// 実際の画面で見る。開くのは http://localhost:5173/?catalog（開発サーバーのときだけ。本番のビルドには入らない）。
// 急須は種から引かず、ふつうの良品を 1 つ写して、見たいところだけを書き換えて作る（すぐに見たい形を出すため）
import {
  HANDLE_NAME,
  KILNS,
  MASTERWORKS,
  SHAPE_NAME,
  kilnById,
  kyusuAt,
  kyusuLabel,
  type HandleType,
  type KilnId,
  type Kyusu,
  type KyusuCues,
  type KyusuLook,
  type KnobId,
  type PatternId,
  type ShapeId,
} from '../core/kyusu';
import {
  DEFECTS,
  FLOW_ODDS,
  GRADES,
  GRADE_BY_ID,
  GOOD_LEVELS,
  RING_ODDS,
  SPARKLE_ODDS,
  comboMultiplier,
  type DefectId,
  type GradeId,
  type LevelOdds,
} from '../core/rules';
import { applyDecision, newRunState, type Decision, type StepResult } from '../core/run';
import type { Sfx } from '../audio/sfx';
import type { Bench } from '../render/bench';
import type { Stage } from '../render/stage';
import type { Hud } from '../ui/hud';
import { esc, yen } from '../lib/format';

/** main.ts の判定の演出に渡す、遊びの進行の口（図鑑では時計を止めない仮のもの） */
interface FxHost {
  score(): number;
  freeze(ms: number): void;
  unfreeze(): void;
  frozen(): boolean;
  live(): boolean;
}

export interface CatalogContext {
  app: HTMLElement;
  stage: Stage;
  bench: Bench;
  hud: Hud;
  sfx: Sfx;
  playDecision: (r: StepResult, h: FxHost) => void;
  playRushStart: () => void;
  tap: () => void;
  pressHole: (on: boolean) => void;
}

interface Item {
  name: string;
  /** 一覧に小さく出す説明（確率など） */
  note: string;
  /** 押したときにすること */
  run: () => void;
}
interface Group {
  title: string;
  items: Item[];
}

// ───── 急須を作る ─────

const NO_CUES: KyusuCues = {
  crack: false,
  lidTilt: 0,
  warp: 0,
  chip: false,
  dull: false,
  stain: false,
  sparkle: 0,
  ring: 0,
  drip: 0,
  stream: 0,
  streamKind: 'split',
  flow: 0,
  leak: 0,
};

const PATTERN_NAME: Record<PatternId, string> = {
  plain: '無地',
  sometsuke: '染付',
  goma: '胡麻',
  hidasuki: '緋襷',
  kanna: '飛びカンナ',
  tsuru: '鶴',
  akae: '赤絵',
  gosai: '五彩',
};
const KNOB_NAME: Record<KnobId, string> = { ball: '玉', button: '平つまみ', ring: '輪' };
const STREAM_NAME = { split: '二股', twist: 'ねじれ', sputter: '途切れ' } as const;

/** 写しのもとにする、ふつうの良品（常滑焼 朱泥 丸形 横手） */
let base: Kyusu | null = null;
function baseKyusu(): Kyusu {
  if (base) return base;
  for (let i = 0; ; i++) {
    const k = kyusuAt('catalog', i);
    if (k.grade === 'ryo' && k.kiln === 'tokoname' && k.clayName === '朱泥' && k.look.shape === 'maru' && k.look.handle === 'side' && k.look.pattern === 'plain') {
      base = k;
      return k;
    }
  }
}

const midValue = (g: GradeId) => {
  const gr = GRADE_BY_ID[g];
  return gr.max > 0 ? Math.round((gr.min + gr.max) / 2 / 100) * 100 : 0;
};

interface MakeSpec {
  grade?: GradeId;
  defect?: DefectId;
  rush?: boolean;
  kiln?: KilnId;
  clay?: { name: string; color: number };
  look?: Partial<KyusuLook>;
  cues?: Partial<KyusuCues>;
  mei?: string | null;
  master?: string | null;
}

let serial = 0;
function make(o: MakeSpec = {}): Kyusu {
  const b = baseKyusu();
  const grade = o.grade ?? (o.defect || o.rush ? 'defect' : 'ryo');
  const kiln = kilnById(o.kiln ?? b.kiln);
  const clay = o.clay ?? (o.kiln ? kiln.clays[0]! : { name: b.clayName, color: b.look.color });
  return {
    ...b,
    // 毎回ちがう番号にする（作っておいた形を取り違えないように）
    index: 1_000_000 + serial++,
    rush: !!o.rush,
    kiln: kiln.id,
    clayName: clay.name,
    grade,
    value: midValue(grade),
    defect: grade === 'defect' ? (o.defect ?? 'hibi') : null,
    cues: { ...NO_CUES, ...o.cues },
    look: { ...b.look, color: clay.color, gloss: kiln.gloss, ...o.look },
    mei: o.mei ?? null,
    master: o.master ?? null,
  };
}

/** 産地の中でいちばん出やすいもの */
const top = <T extends { weight: number }>(xs: readonly T[]): T => xs.reduce((a, b) => (b.weight > a.weight ? b : a));

function kilnLook(id: KilnId): Partial<KyusuLook> {
  const k = kilnById(id);
  const shape = top(k.shapes).id;
  return { shape, handle: shape === 'hohin' ? 'none' : top(k.handles).type, pattern: top(k.patterns).id };
}

// ───── 確率の書き方 ─────

const pct = (x: number) => `${Math.round(x * 100)}%`;
const defectNote = (id: DefectId) => {
  const total = DEFECTS.reduce((a, d) => a + d.weight, 0);
  const d = DEFECTS.find((x) => x.id === id)!;
  return `不良の約 ${Math.round((d.weight / total) * 100)}%・見た目に出る ${pct(d.visible)}・鈍い音 ${pct(d.dull)}`;
};
/** 段階 lv が出やすい等級を上から並べる */
const levelNote = (odds: Record<GradeId, LevelOdds>, lv: number) =>
  GRADES.filter((g) => odds[g.id][lv - 1]! > 0)
    .map((g) => `${g.name} ${odds[g.id][lv - 1]}%`)
    .reverse()
    .join('・');

// ───── 画面 ─────

const STYLE = `
#catalog { position: absolute; left: 0; right: 0; bottom: 0; height: 46%; z-index: 8; display: flex; flex-direction: column;
  background: rgba(16, 12, 9, 0.94); border-top: 1px solid rgba(255, 230, 190, 0.25); color: #f3e9d8; font-size: 13px; touch-action: pan-y; }
#catalog .cat-tabs { display: flex; gap: 4px; padding: 6px 8px 0; }
#catalog .cat-tabs button { flex: 1; padding: 8px 0; border: 0; border-radius: 8px 8px 0 0; background: rgba(255,255,255,0.06); color: inherit; font: inherit; font-weight: 700; }
#catalog .cat-tabs button[aria-selected='true'] { background: rgba(255, 214, 140, 0.22); color: #ffe2a8; }
#catalog .cat-info { padding: 6px 10px; min-height: 52px; border-bottom: 1px solid rgba(255,255,255,0.08); line-height: 1.45; }
#catalog .cat-info b { color: #ffe2a8; }
#catalog .cat-info small { display: block; opacity: 0.75; }
#catalog .cat-acts { display: flex; gap: 6px; padding: 6px 8px; }
#catalog .cat-acts button { flex: 1; padding: 7px 0; border: 1px solid rgba(255,255,255,0.2); border-radius: 8px; background: rgba(255,255,255,0.08); color: inherit; font: inherit; user-select: none; -webkit-user-select: none; }
#catalog .cat-list { flex: 1; overflow-y: auto; padding: 0 8px 16px; overscroll-behavior: contain; }
#catalog h3 { margin: 10px 2px 4px; font-size: 12px; color: #c9b89c; font-weight: 700; }
#catalog .cat-item { display: block; width: 100%; text-align: left; margin: 3px 0; padding: 7px 10px; border: 0; border-radius: 8px; background: rgba(255,255,255,0.06); color: inherit; font: inherit; }
#catalog .cat-item.on { background: rgba(255, 214, 140, 0.2); }
#catalog .cat-item span { display: block; font-size: 11px; opacity: 0.7; margin-top: 1px; }
#catalog .bad b { color: #ff9a84; } #catalog .good b { color: #a8e6a0; }
#app.catalog .hud-time, #app.catalog #timebar { visibility: hidden; }
`;

/** いまの急須の手がかりを、短い言葉で並べる */
function cueWords(k: Kyusu): string {
  const c = k.cues;
  const w: string[] = [];
  if (c.crack) w.push('ひびの線');
  if (c.lidTilt) w.push(`蓋の傾き ${Math.abs(c.lidTilt).toFixed(0)}°`);
  if (c.warp) w.push('胴の歪み');
  if (c.chip) w.push('注ぎ口の欠け');
  if (c.stain) w.push('汚れ');
  if (c.dull) w.push('鈍い音');
  if (c.leak) w.push(`穴を押さえたときの漏れ ${c.leak.toFixed(2)}`);
  if (c.drip) w.push(`雫 ${c.drip.toFixed(2)}`);
  if (c.stream) w.push(`筋の乱れ（${STREAM_NAME[c.streamKind]}）${c.stream.toFixed(2)}`);
  if (c.sparkle) w.push(`きらめき ${c.sparkle}`);
  if (c.ring) w.push(`響き ${c.ring}`);
  if (c.flow) w.push(`水の筋 ${c.flow}`);
  return w.length ? w.join('・') : '手がかりなし（ふつう）';
}

export function openCatalog(ctx: CatalogContext) {
  const { app, stage, bench, hud } = ctx;
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.appendChild(style);
  app.classList.add('catalog');
  // 急須を板の上に見せる（正で中身が上へ）
  stage.setViewShift(150);
  bench.reset();

  const root = document.createElement('div');
  root.id = 'catalog';
  root.innerHTML = `
    <div class="cat-tabs" role="tablist">
      <button data-tab="cues" aria-selected="true">評価項目</button>
      <button data-tab="kinds">急須の種類</button>
      <button data-tab="fx">演出</button>
    </div>
    <div class="cat-info">一覧から選ぶと台に乗せる（演出はそのまま判定して見せる）<small>「注ぐ」は押している間。「穴」は入にすると注ぐ間ずっと押さえる。急須を直接叩く・持って傾けるのもできる</small></div>
    <div class="cat-acts">
      <button data-act="tap">叩く</button>
      <button data-act="pour">注ぐ</button>
      <button data-act="hole">穴：切</button>
      <button data-act="again">もう一度</button>
    </div>
    <div class="cat-list"></div>`;
  app.appendChild(root);
  const info = root.querySelector<HTMLElement>('.cat-info')!;
  const list = root.querySelector<HTMLElement>('.cat-list')!;
  // 板の上の操作が、うしろの急須の操作（持つ・払う）にならないように
  for (const t of ['pointerdown', 'pointerup', 'pointermove'] as const) root.addEventListener(t, (e) => e.stopPropagation());

  let last: Item | null = null;
  let lastBtn: HTMLElement | null = null;

  const setInfo = (k: Kyusu, head: string) => {
    const grade = GRADE_BY_ID[k.grade];
    const value = k.value ? `・${yen(k.value)}円` : '';
    const name = k.mei ? `銘「${k.mei}」 ${kyusuLabel(k)}` : kyusuLabel(k);
    info.innerHTML = `<b>${esc(head)}</b>　${esc(grade.name)}${value}<small>${esc(name)}</small><small>${esc(cueWords(k))}</small>`;
  };

  /** 台に乗せる（評価項目・急須の種類） */
  const present = (k: Kyusu, head: string) => {
    app.classList.remove('fever', 'rush');
    $hud(false);
    bench.reset();
    bench.present(k, 300, k.rush ? 'drop' : 'slide');
    setInfo(k, head);
  };

  // ───── 演出 ─────
  let st = newRunState();
  const host: FxHost = { score: () => st.score, freeze: () => undefined, unfreeze: () => undefined, frozen: () => false, live: () => true };
  const $hud = (on: boolean) => {
    (app.querySelector('#hud') as HTMLElement).hidden = !on;
    if (!on) (app.querySelector('#combo') as HTMLElement).hidden = true;
  };
  /** 急須を乗せて、少し待ってから判定し、遊んでいるときと同じ演出を出す */
  const playFx = (k: Kyusu, d: Decision, head: string, combo = 0, before?: () => void) => {
    app.classList.remove('fever', 'rush');
    hud.reset();
    $hud(true);
    st = newRunState();
    st.combo = combo;
    hud.setCombo(combo, comboMultiplier(combo));
    bench.reset();
    bench.present(k, 250, k.rush ? 'drop' : 'slide');
    before?.();
    setInfo(k, head);
    setTimeout(() => ctx.playDecision(applyDecision(st, k, d), host), 700);
  };

  // ───── 一覧の中身 ─────
  const visible = (id: DefectId, name: string, cues: Partial<KyusuCues>, how: string): Item => ({
    name,
    note: `${how}｜${defectNote(id)}`,
    run: () => present(make({ defect: id, cues }), name),
  });
  const plainItem = (name: string, note: string, spec: MakeSpec): Item => ({ name, note, run: () => present(make(spec), name) });

  const cueGroups: Group[] = [
    {
      title: '基準',
      items: [plainItem('ふつうの良品', '手がかりが何も出ていない良品。見比べのもと', {})],
    },
    {
      title: '悪いところ（不良のしるし）',
      items: [
        visible('hibi', 'ひび：胴の細い割れ線', { crack: true, dull: true }, '見る（回って正面に来たとき）・叩く'),
        visible('hibi', 'ひび：見えないが鈍い音', { dull: true }, '叩くと「コツッ」'),
        visible('futa', '蓋の合わせ不良：蓋の傾き', { lidTilt: 9, leak: 0.8 }, '見る・台に乗るとカタカタ'),
        visible('futa', '蓋の合わせ不良：穴を押さえても止まらない', { leak: 0.9 }, '注ぎながら穴を押さえる（傾きは見えない）'),
        visible('yugami', '胴の歪み', { warp: 0.13 }, '見る（胴が楕円）'),
        visible('kake', '注ぎ口の欠け', { chip: true, stream: 0.6, streamKind: 'split' }, '見る・注ぐと筋が二股'),
        visible('yogore', '汚れ', { stain: true }, '見る（縁のくっきりした汚れ）'),
        visible('mizukire', '水切れ不良', { drip: 0.85 }, '注いで止める（雫が伝って垂れる）'),
        visible('dashi', '水の出の乱れ：二股', { stream: 0.9, streamKind: 'split' }, '注ぐ'),
        visible('dashi', '水の出の乱れ：ねじれ', { stream: 0.9, streamKind: 'twist' }, '注ぐ'),
        visible('dashi', '水の出の乱れ：途切れ', { stream: 0.9, streamKind: 'sputter' }, '注ぐ'),
      ],
    },
    ...(
      [
        ['良いところ：見た目のきらめき', 'sparkle', SPARKLE_ODDS, '見る'],
        ['良いところ：叩いた音の響き', 'ring', RING_ODDS, '叩く'],
        ['良いところ：水の筋', 'flow', FLOW_ODDS, '注ぐ'],
      ] as const
    ).map(([title, key, odds, how]) => ({
      title,
      items: Array.from({ length: GOOD_LEVELS }, (_, i) => i + 1).map((lv) =>
        plainItem(`段階 ${lv}`, `${how}｜${levelNote(odds, lv) || '（どの等級にも出ない）'}`, { cues: { [key]: lv } }),
      ),
    })),
  ];

  const kindItem = (name: string, note: string, spec: MakeSpec): Item => ({
    name,
    note,
    run: () => {
      const k = make(spec);
      present(k, name);
    },
  });
  const SHAPE_KILN: Record<ShapeId, KilnId> = {
    maru: 'tokoname',
    hira: 'tokoname',
    tsutsu: 'bizen',
    nashi: 'yixing',
    sekihyo: 'yixing',
    seishi: 'yixing',
    tekkyu: 'banko',
    hohin: 'tokoname',
  };
  const PATTERN_KILN: Record<PatternId, [KilnId, number]> = {
    plain: ['tokoname', 0],
    sometsuke: ['arita', 0],
    goma: ['bizen', 0],
    hidasuki: ['bizen', 1],
    kanna: ['tokoname', 0],
    tsuru: ['banko', 0],
    akae: ['kyo', 0],
    gosai: ['kutani', 0],
  };
  const HANDLE_KILN: Record<HandleType, [KilnId, ShapeId]> = {
    side: ['tokoname', 'maru'],
    back: ['yixing', 'maru'],
    top: ['arita', 'maru'],
    none: ['tokoname', 'hohin'],
  };
  const kindGroups: Group[] = [
    {
      title: '産地と土',
      items: KILNS.flatMap((kl) =>
        kl.clays.map((c) =>
          kindItem(`${kl.name} ${c.name}`, `形・取っ手・模様はこの産地でいちばん出やすいもの`, { kiln: kl.id, clay: c, look: kilnLook(kl.id) }),
        ),
      ),
    },
    {
      title: '形',
      items: (Object.keys(SHAPE_NAME) as ShapeId[]).map((s) =>
        kindItem(SHAPE_NAME[s], `${kilnById(SHAPE_KILN[s]).name}で`, {
          kiln: SHAPE_KILN[s],
          look: { ...kilnLook(SHAPE_KILN[s]), shape: s, handle: s === 'hohin' ? 'none' : top(kilnById(SHAPE_KILN[s]).handles).type, pattern: 'plain' },
        }),
      ),
    },
    {
      title: '取っ手',
      items: (Object.keys(HANDLE_KILN) as HandleType[]).map((h) =>
        kindItem(h === 'none' ? 'なし（宝瓶）' : HANDLE_NAME[h], `${kilnById(HANDLE_KILN[h][0]).name}で`, {
          kiln: HANDLE_KILN[h][0],
          look: { ...kilnLook(HANDLE_KILN[h][0]), shape: HANDLE_KILN[h][1], handle: h },
        }),
      ),
    },
    {
      title: '模様',
      items: (Object.keys(PATTERN_KILN) as PatternId[]).map((p) => {
        const [kid, ci] = PATTERN_KILN[p];
        const kl = kilnById(kid);
        return kindItem(PATTERN_NAME[p], `${kl.name} ${kl.clays[ci]!.name}で`, { kiln: kid, clay: kl.clays[ci], look: { ...kilnLook(kid), pattern: p } });
      }),
    },
    {
      title: 'つまみ',
      items: (['ball', 'button', 'ring'] as KnobId[]).map((n) => kindItem(KNOB_NAME[n], '常滑焼 朱泥で', { look: { knob: n } })),
    },
    {
      title: '名工の作（絶品以上）',
      items: MASTERWORKS.map((m) =>
        kindItem(`${m.maker} ${m.title}`, `出る等級：${m.grades.map((g) => GRADE_BY_ID[g].name).join('・')}`, {
          grade: m.grades[0],
          kiln: m.kiln,
          clay: m.clay,
          master: m.id,
          look: { shape: m.shape, handle: m.handle, pattern: m.pattern },
        }),
      ),
    },
  ];

  /** 等級ごとの出荷の演出に使う急須（逸品・名品は銘、絶品以上は名工の作） */
  const gradeKyusu = (g: GradeId): Kyusu => {
    const m = MASTERWORKS.find((x) => x.grades.includes(g));
    if (['zeppin', 'kokuho', 'maboroshi'].includes(g) && m) {
      return make({ grade: g, kiln: m.kiln, clay: m.clay, master: m.id, look: { shape: m.shape, handle: m.handle, pattern: m.pattern } });
    }
    return make({ grade: g, mei: g === 'ippin' || g === 'meihin' ? '月影' : null });
  };
  const fxItem = (name: string, note: string, k: () => Kyusu, d: Decision, combo = 0, before?: () => void): Item => ({
    name,
    note,
    run: () => playFx(k(), d, name, combo, before),
  });
  const fxGroups: Group[] = [
    {
      title: 'マイナスの演出',
      items: [
        fxItem('不良品を出荷（クレーム）', '−20,000円', () => make({ defect: 'hibi', cues: { crack: true } }), 'ship'),
        fxItem('良品を割る（もったいない）', '−5,000円', () => make({ grade: 'ryo' }), 'smash'),
        fxItem('名品を割る（大惨事）', '−5,000円・スローモーション', () => gradeKyusu('meihin'), 'smash'),
        fxItem('幻を割る（大惨事）', '−5,000円・スローモーション', () => gradeKyusu('maboroshi'), 'smash'),
        fxItem('コンボが切れる（フィーバー中）', '×3 から 0 へ', () => make({ grade: 'ryo' }), 'smash', 25, () => app.classList.add('fever')),
      ],
    },
    {
      title: 'プラスの演出：割る',
      items: [
        fxItem('不良品を割る', '割り賞 2,000円・小判 2 枚', () => make({ defect: 'hibi', cues: { crack: true } }), 'smash'),
        fxItem('B品を割る', '割り賞・小判なし', () => make({ rush: true, defect: 'hibi', cues: { crack: true } }), 'smash'),
        {
          name: 'B品の山が始まる',
          note: '太鼓・画面のふちが赤く脈打つ',
          run: () => {
            present(make({ rush: true, defect: 'yugami', cues: { warp: 0.13 } }), 'B品の山が始まる');
            $hud(true);
            ctx.playRushStart();
          },
        },
      ],
    },
    {
      title: 'プラスの演出：出荷（等級ごと）',
      items: GRADES.filter((g) => g.id !== 'defect').map((g) => fxItem(`${g.name}を出荷`, `${yen(midValue(g.id))}円`, () => gradeKyusu(g.id), 'ship')),
    },
    {
      title: 'プラスの演出：コンボ',
      items: [
        fxItem('5 コンボ', '×1.5', () => make({ grade: 'nami' }), 'ship', 4),
        fxItem('10 コンボ', '×2', () => make({ grade: 'nami' }), 'ship', 9),
        fxItem('20 コンボ（フィーバー）', '×3・画面のふちに虹', () => make({ grade: 'nami' }), 'ship', 19),
      ],
    },
  ];

  const tabs: Record<string, { groups: Group[]; cls: (title: string) => string }> = {
    cues: { groups: cueGroups, cls: (t) => (t.startsWith('悪い') ? 'bad' : t.startsWith('良い') ? 'good' : '') },
    kinds: { groups: kindGroups, cls: () => '' },
    fx: { groups: fxGroups, cls: (t) => (t.startsWith('マイナス') ? 'bad' : 'good') },
  };

  const render = (tab: string) => {
    const t = tabs[tab]!;
    list.innerHTML = '';
    list.scrollTop = 0;
    for (const g of t.groups) {
      const h = document.createElement('h3');
      h.textContent = g.title;
      list.appendChild(h);
      for (const it of g.items) {
        const b = document.createElement('button');
        b.className = `cat-item ${t.cls(g.title)}`;
        b.innerHTML = `<b>${esc(it.name)}</b><span>${esc(it.note)}</span>`;
        b.addEventListener('click', () => {
          ctx.sfx.unlock();
          lastBtn?.classList.remove('on');
          b.classList.add('on');
          lastBtn = b;
          last = it;
          it.run();
        });
        list.appendChild(b);
      }
    }
  };
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
    b.addEventListener('click', () => {
      for (const o of root.querySelectorAll('[data-tab]')) o.setAttribute('aria-selected', String(o === b));
      render(b.dataset.tab!);
    });
  }

  // 操作：叩く・注ぐ（押している間）・穴を押さえる（押している間）・もう一度
  const act = (name: string) => root.querySelector<HTMLButtonElement>(`[data-act="${name}"]`)!;
  act('tap').addEventListener('click', () => {
    ctx.sfx.unlock();
    ctx.tap();
  });
  const holdBtn = (el: HTMLElement, on: () => void, off: () => void) => {
    el.addEventListener('pointerdown', (e) => {
      ctx.sfx.unlock();
      el.setPointerCapture(e.pointerId);
      on();
    });
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
  };
  // 穴は押すたびに入・切（マウスでは「注ぐ」と同時に押せないため）。注いでいる間だけ効く
  let holeOn = false;
  holdBtn(
    act('pour'),
    () => {
      bench.pourByKey(true);
      if (holeOn) ctx.pressHole(true);
    },
    () => bench.pourByKey(false),
  );
  act('hole').addEventListener('click', () => {
    holeOn = !holeOn;
    act('hole').textContent = `穴：${holeOn ? '入' : '切'}`;
    ctx.pressHole(holeOn);
  });
  act('again').addEventListener('click', () => last?.run());

  render('cues');
  // はじめはふつうの良品を乗せ、使い方の文を残す
  const help = info.innerHTML;
  cueGroups[0]!.items[0]!.run();
  info.innerHTML = help;
}
