// 開発時だけ、処理の重さを window.__kyusuPerf に残す（tools/shots が読む）。本番のビルドでは何もしない

interface PerfEntry {
  max: number;
  sum: number;
  count: number;
  n: number;
}

export function devPerf(name: string, ms: number, n = 0) {
  if (!import.meta.env.DEV) return;
  const w = window as unknown as { __kyusuPerf?: Record<string, PerfEntry> };
  const p = (w.__kyusuPerf ??= {});
  const e = (p[name] ??= { max: 0, sum: 0, count: 0, n: 0 });
  e.max = Math.max(e.max, ms);
  e.sum += ms;
  e.count++;
  e.n = Math.max(e.n, n);
}

/** 手が空いたときに呼ぶ（requestIdleCallback がない Safari では少し遅らせて呼ぶ） */
export function whenIdle(fn: () => void) {
  const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 400 });
  else setTimeout(fn, 60);
}
