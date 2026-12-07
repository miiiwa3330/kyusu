import { describe, expect, it } from 'vitest';
import { createRng, hashString } from './rng';
import { MASTERWORKS, isRush, kyusuAt, kyusuLabel } from './kyusu';
import { KINDS } from './kinds';
import { applyDecision, newRunState, replayRun, validateActions, type Action, type Decision } from './run';
import { CLAIM_PENALTY, ENTER_MS, FLOW_ODDS, GOOD_LEVELS, GRADES, GRADE_RANK, RING_ODDS, ROUND_MS, SMASH_REWARD, SPARKLE_ODDS, WASTE_PENALTY, comboMultiplier } from './rules';
import type { Kyusu } from './kyusu';

describe('rng', () => {
  it('同じ種なら同じ列になる', () => {
    const a = createRng('abc');
    const b = createRng('abc');
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });
  it('違う種なら違う列になる', () => {
    expect(createRng('abc').next()).not.toBe(createRng('abd').next());
    expect(hashString('a')).not.toBe(hashString('b'));
  });
  it('0 以上 1 未満', () => {
    const r = createRng(1);
    for (let i = 0; i < 10000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('急須の生成', () => {
  it('種と順番だけで決まる', () => {
    expect(kyusuAt('seed1', 5)).toEqual(kyusuAt('seed1', 5));
    expect(kyusuAt('seed1', 5)).not.toEqual(kyusuAt('seed1', 6));
  });

  it('等級の出方が重みに近い（20 万個）', () => {
    const counts: Record<string, number> = {};
    let n = 0;
    for (let s = 0; s < 400; s++) {
      for (let i = 0; i < 500; i++) {
        const k = kyusuAt(`s${s}`, i);
        if (k.rush) continue;
        counts[k.grade] = (counts[k.grade] ?? 0) + 1;
        n++;
      }
    }
    for (const g of GRADES) {
      const p = (counts[g.id] ?? 0) / n;
      expect(Math.abs(p - g.weight / 100)).toBeLessThan(Math.max(0.004, (g.weight / 100) * 0.15));
    }
  });

  it('不良品だけが不良を持ち、鑑定額は 0', () => {
    for (let i = 0; i < 2000; i++) {
      const k = kyusuAt('x', i);
      if (k.grade === 'defect') {
        expect(k.defect).not.toBeNull();
        expect(k.value).toBe(0);
      } else {
        expect(k.defect).toBeNull();
        expect(k.value).toBeGreaterThan(0);
      }
    }
  });

  it('割り放題は最初の 10〜14 個のあとに始まり、すべて不良品で手がかりが見える', () => {
    let firstRush = -1;
    for (let i = 0; i < 200; i++) {
      if (isRush('r', i)) {
        if (firstRush < 0) firstRush = i;
        const k = kyusuAt('r', i);
        expect(k.grade).toBe('defect');
        expect(k.cues.crack || k.cues.lidTilt !== 0 || k.cues.warp > 0 || k.cues.chip || k.cues.stain).toBe(true);
      }
    }
    expect(firstRush).toBeGreaterThanOrEqual(10);
    expect(firstRush).toBeLessThanOrEqual(14);
  });

  it('汚れは汚れの不良だけに付き、良品には付かない。音は良品と同じくらいしか鈍くならない', () => {
    let yogore = 0;
    let seen = 0;
    let dull = 0;
    for (let i = 0; i < 6000; i++) {
      const k = kyusuAt('yogore', i);
      if (k.cues.stain) expect(k.defect).toBe('yogore');
      if (k.defect === 'yogore' && !k.rush) {
        yogore++;
        if (k.cues.stain) seen++;
        if (k.cues.dull) dull++;
      }
    }
    expect(yogore).toBeGreaterThan(200);
    expect(seen / yogore).toBeGreaterThan(0.75);
    expect(seen / yogore).toBeLessThan(0.95);
    expect(dull / yogore).toBeLessThan(0.12);
  });

  it('水切れ・水の出の不良は、見た目に出ず、注いだときの手がかりだけを持つ', () => {
    let seen = 0;
    for (let i = 0; i < 4000; i++) {
      const k = kyusuAt('pour', i);
      if (k.defect === 'mizukire' || k.defect === 'dashi') {
        seen++;
        expect(k.rush).toBe(false);
        expect(k.cues.crack || k.cues.lidTilt !== 0 || k.cues.warp > 0 || k.cues.chip || k.cues.stain).toBe(false);
        if (k.defect === 'mizukire') expect(k.cues.drip).toBeGreaterThanOrEqual(0.55);
        else expect(k.cues.stream).toBeGreaterThanOrEqual(0.55);
      }
      // 良品には、まぎらわしい手がかり（鈍い音・雫・筋の揺れ）が出ない
      if (k.grade !== 'defect') {
        expect(k.cues.dull).toBe(false);
        expect(k.cues.drip).toBe(0);
        expect(k.cues.stream).toBe(0);
      }
    }
    expect(seen).toBeGreaterThan(100);
  });

  it('蓋の合わせ不良だけが、穴を押さえても止まらない', () => {
    for (let i = 0; i < 4000; i++) {
      const k = kyusuAt('seal', i);
      if (k.defect === 'futa') expect(k.cues.leak).toBeGreaterThanOrEqual(0.45);
      else expect(k.cues.leak).toBe(0);
    }
  });

  it('良いところ（きらめき・響き・水の筋）は 0〜10 で、等級が高いほど平均が上がる', () => {
    const sum: Record<string, { n: number; sparkle: number; ring: number; flow: number }> = {};
    for (let s = 0; s < 400; s++) {
      for (let i = 0; i < 300; i++) {
        const k = kyusuAt(`lv${s}`, i);
        const c = k.cues;
        for (const v of [c.sparkle, c.ring, c.flow]) {
          expect(Number.isInteger(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(10);
        }
        // B品の山・鈍い音・筋の乱れる不良には、良いところが出ない
        if (k.rush) expect(c.sparkle + c.ring + c.flow).toBe(0);
        if (c.dull) expect(c.ring).toBe(0);
        if (k.defect === 'dashi' || k.defect === 'kake') expect(c.flow).toBe(0);
        // 不良品に出るのは段階 1 か 2 まで（まぎらわしさ）
        if (k.grade === 'defect') expect(Math.max(c.sparkle, c.ring, c.flow)).toBeLessThanOrEqual(2);
        const e = (sum[k.grade] ??= { n: 0, sparkle: 0, ring: 0, flow: 0 });
        e.n++;
        e.sparkle += c.sparkle;
        e.ring += c.ring;
        e.flow += c.flow;
      }
    }
    const order = ['nami', 'ryo', 'jouhin', 'ippin', 'meihin', 'zeppin'] as const;
    for (const key of ['sparkle', 'ring', 'flow'] as const) {
      const avg = order.map((g) => sum[g]![key] / sum[g]!.n);
      for (let i = 1; i < avg.length; i++) expect(avg[i]!).toBeGreaterThan(avg[i - 1]!);
    }
  });

  it('札の呼び名', () => {
    for (let i = 0; i < 50; i++) expect(kyusuLabel(kyusuAt('x', i))).toMatch(/(急須|壺|宝瓶|土瓶|絞り出し)$/);
  });
});

const fakeKyusu = (over: Partial<Kyusu>): Kyusu => ({ ...kyusuAt('fake', 0), rush: false, ...over });

describe('点数', () => {
  it('不良品を割ると割り賞、良い品を出荷すると鑑定額', () => {
    const s = newRunState();
    const r1 = applyDecision(s, fakeKyusu({ grade: 'defect', value: 0, defect: 'hibi' }), 'smash');
    expect(r1.delta).toBe(SMASH_REWARD);
    const r2 = applyDecision(s, fakeKyusu({ grade: 'ryo', value: 8000, defect: null }), 'ship');
    expect(r2.delta).toBe(8000);
    expect(s.score).toBe(SMASH_REWARD + 8000);
    expect(s.combo).toBe(2);
  });

  it('不良品を出荷するとクレームでコンボが切れる', () => {
    const s = newRunState();
    applyDecision(s, fakeKyusu({ grade: 'defect', value: 0, defect: 'hibi' }), 'smash');
    const r = applyDecision(s, fakeKyusu({ grade: 'defect', value: 0, defect: 'hibi' }), 'ship');
    expect(r.delta).toBe(-CLAIM_PENALTY);
    expect(s.combo).toBe(0);
    expect(s.claims).toBe(1);
  });

  it('良い品を割ると「もったいない」で引かれ、割った額に入る', () => {
    const s = newRunState();
    const r = applyDecision(s, fakeKyusu({ grade: 'meihin', value: 200000, defect: null, master: 'jozan-1' }), 'smash');
    expect(r.delta).toBe(-WASTE_PENALTY);
    expect(s.wastedValue).toBe(200000);
    expect(s.bestSmashed?.master).toBe('jozan-1');
  });

  it('コンボの倍率', () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(4)).toBe(1);
    expect(comboMultiplier(5)).toBe(1.5);
    expect(comboMultiplier(10)).toBe(2);
    expect(comboMultiplier(25)).toBe(3);
  });

  it('検算はその場の計算と同じになる', () => {
    const seed = 'replay';
    const s = newRunState();
    const actions: Action[] = [];
    for (let i = 0; i < 40; i++) {
      const k = kyusuAt(seed, i);
      const d: Decision = (k.cues.dull || k.cues.crack) ? 'smash' : 'ship';
      applyDecision(s, k, d);
      actions.push({ d: d === 'smash' ? 0 : 1, t: i * 300 });
    }
    expect(replayRun(seed, actions)).toEqual(s);
  });
});

describe('記録の確かめ', () => {
  const ok: Action[] = [
    { d: 0, t: 500 },
    { d: 1, t: 900 },
  ];
  it('ふつうの記録は通す', () => {
    expect(validateActions('v', ok, { elapsedMs: 61_000 })).toBeNull();
  });
  it('形がおかしい・時間の外・速すぎる・早く届いたものは止める', () => {
    expect(validateActions('v', 'x')).not.toBeNull();
    expect(validateActions('v', [{ d: 2, t: 0 }])).not.toBeNull();
    expect(validateActions('v', [{ d: 0, t: ROUND_MS + 5000 }])).not.toBeNull();
    expect(validateActions('v', [{ d: 0, t: 1000 }, { d: 0, t: 1000 + ENTER_MS * 0.5 }])).not.toBeNull();
    expect(validateActions('v', [{ d: 0, t: 10 }, { d: 0, t: 50_000 }], { elapsedMs: 20_000 })).not.toBeNull();
  });
});

describe('釣り合い（手がかりを見る価値があるか）', () => {
  // 作戦ごとに、30 秒で判定できる数（速さ）も変えて点を比べる。
  // 連打（見ない）は 1 個 0.25 秒＝約 110 個、音だけで決める（叩いて即判定）は約 0.6 秒＝50 個、
  // 見た目と音を読むのは約 1.3 秒＝23 個として計算する（実際の速さは人による。目安）。
  // 幻（1 億円）のようなまれな大当たりがあるので、平均は数回の大当たりで大きく揺れる。
  // ふつうの 1 回の手応えは中央値で比べ、平均は参考に出す（2026-12-07。docs/product/game.md「釣り合い」）
  const play = (strategy: (k: Kyusu) => Decision, count: number) => {
    const runs = 1000;
    const xs: number[] = [];
    for (let s = 0; s < runs; s++) {
      const st = newRunState();
      for (let i = 0; i < count; i++) {
        const k = kyusuAt(`bal${s}`, i);
        applyDecision(st, k, strategy(k));
      }
      xs.push(st.score);
    }
    xs.sort((a, b) => a - b);
    return { mean: Math.round(xs.reduce((a, b) => a + b, 0) / runs), median: xs[runs / 2]! };
  };
  const looksBad = (k: Kyusu) => k.cues.crack || k.cues.lidTilt !== 0 || k.cues.warp > 0 || k.cues.chip || k.cues.stain;
  const smashSpam = play(() => 'smash', 110);
  const shipSpam = play(() => 'ship', 110);
  const soundOnly = play((k) => (k.rush || k.cues.dull ? 'smash' : 'ship'), 50);
  const readCues = play((k) => (k.rush || k.cues.dull || looksBad(k) ? 'smash' : 'ship'), 23);
  // 見た目と音で怪しくないものだけ注いで確かめる（注ぐと 1 個 2 秒ほどかかる。平均 1.6 秒として 19 個）
  const pourBad = (k: Kyusu) => k.cues.drip > 0.45 || k.cues.stream > 0.45 || k.cues.leak > 0.3;
  const readAndPour = play((k) => (k.rush || k.cues.dull || looksBad(k) || pourBad(k) ? 'smash' : 'ship'), 19);
  const perfect = play((k) => (k.grade === 'defect' ? 'smash' : 'ship'), 23);

  it('見ずに連打してもほとんど稼げず、手がかりを読むほど稼げる', () => {
    console.info('平均と中央値', { smashSpam, shipSpam, soundOnly, readCues, readAndPour, perfect });
    // 割る連打は B品の山（割り放題）の分だけ少し残る。読む遊び方の 1/3 未満ならよい
    // （60 秒のときは 1/5 未満。30 秒は読んで稼げる分が減り、割り放題の分の割合が上がった）
    expect(smashSpam.median).toBeLessThan(readCues.median / 3);
    // 出荷の連打は、ふつうは大きく損をする（ごくまれに大当たりを引いて勝つことはある）
    expect(shipSpam.median).toBeLessThan(0);
    expect(shipSpam.mean).toBeLessThan(0);
    expect(readCues.median).toBeGreaterThan(50_000);
    expect(perfect.median).toBeGreaterThan(readCues.median);
  });

  it('注いで確かめると、見て聞くだけより稼げる', () => {
    expect(readAndPour.median).toBeGreaterThan(readCues.median);
    expect(readAndPour.mean).toBeGreaterThan(readCues.mean);
  });
});

describe('良いところの確率表', () => {
  it('どの表も 10 段階で、合計は 100% 以下', () => {
    for (const odds of [SPARKLE_ODDS, RING_ODDS, FLOW_ODDS]) {
      for (const row of Object.values(odds)) {
        expect(row.length).toBe(GOOD_LEVELS);
        expect(row.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('等級と名工の急須', () => {
  it('逸品以上はすべて名工の作で、それより下と不良品には付かない。作の産地と形になる', () => {
    let found = 0;
    for (let i = 0; i < 400_000; i++) {
      const k = kyusuAt('masters', i);
      if (k.master) {
        found++;
        const m = MASTERWORKS.find((x) => x.id === k.master)!;
        expect(m.grade).toBe(k.grade);
        expect(k.kiln).toBe(m.kiln);
        expect(k.look.form).toBe(m.id);
        expect(k.kind).toBeNull();
        expect(kyusuLabel(k)).toBe(`${m.maker} ${m.title}`);
      } else {
        expect(GRADE_RANK[k.grade]).toBeLessThan(GRADE_RANK.ippin);
      }
    }
    expect(found).toBeGreaterThan(1000);
  });

  it('名工の作は 50 点で、逸品以上のどの等級にも 1 つ以上ある', () => {
    expect(MASTERWORKS.length).toBe(50);
    expect(new Set(MASTERWORKS.map((m) => m.id)).size).toBe(50);
    for (const g of ['ippin', 'meihin', 'zeppin', 'kokuho', 'maboroshi'] as const) {
      expect(MASTERWORKS.some((m) => m.grade === g)).toBe(true);
    }
  });

  it('ふつうの急須は 50 の型のどれか。型の産地・土・形になり、どの型も出る', () => {
    expect(KINDS.length).toBe(50);
    expect(new Set(KINDS.map((x) => x.id)).size).toBe(50);
    const seen = new Set<string>();
    for (let i = 0; i < 20_000; i++) {
      const k = kyusuAt('kinds', i);
      if (k.master) continue;
      const kd = KINDS.find((x) => x.id === k.kind)!;
      expect(kd).toBeTruthy();
      expect(k.kiln).toBe(kd.kiln);
      expect(k.look.form).toBe(kd.id);
      if (kd.clays) expect(kd.clays).toContain(k.clayName);
      expect(kyusuLabel(k).endsWith(kd.name)).toBe(true);
      seen.add(kd.id);
    }
    expect(seen.size).toBe(50);
  });
});

describe('結果の「名のある急須」', () => {
  it('名工の作だけを、出荷と割ったの区別つきで会った順に残す', () => {
    const st = newRunState();
    const expected: { index: number; shipped: boolean }[] = [];
    for (let i = 0; i < 2000; i++) {
      const k = kyusuAt('named', i);
      const d: Decision = i % 2 ? 'ship' : 'smash';
      applyDecision(st, k, d);
      if (GRADE_RANK[k.grade] >= GRADE_RANK.ippin) expected.push({ index: k.index, shipped: d === 'ship' });
    }
    expect(expected.length).toBeGreaterThan(10);
    expect(st.named.map((n) => ({ index: n.index, shipped: n.shipped }))).toEqual(expected);
    for (const n of st.named) expect(n.master).toBeTruthy();
  });
});
