// 操作の案内：薄い白い指が、急須から上へ払う（割る）・下へ払う（出荷）を交互にやって見せる。
// 遊び始めと、しばらく割る・出荷がないときに出す（docs/product/screens.md「遊ぶ画面」）
const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

/** 割る・出荷がこの時間ないと出す（ms） */
export const COACH_IDLE_MS = 5000;
/** 画面に触れてから、この時間は出さない（叩く・注ぐの最中に邪魔をしない） */
export const COACH_TOUCH_QUIET_MS = 1500;

export class Coach {
  private el = $('#coach');

  get shown() {
    return !this.el.hidden;
  }

  /** x・y は急須の中心の、#app の中での位置（px） */
  show(x: number, y: number) {
    const el = this.el;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    if (!el.hidden) return;
    el.hidden = false;
    // アニメーションを頭から
    for (const h of el.querySelectorAll<HTMLElement>('.coach-hand')) {
      h.style.animation = 'none';
      void h.offsetWidth;
      h.style.animation = '';
    }
  }

  hide() {
    this.el.hidden = true;
  }
}
