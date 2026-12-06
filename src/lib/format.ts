export const yen = (n: number): string => Math.round(n).toLocaleString('ja-JP');

export const signedYen = (n: number): string => (n < 0 ? `−${yen(-n)}` : `+${yen(n)}`);

/** HTML に入れる文字を逃がす */
export const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
