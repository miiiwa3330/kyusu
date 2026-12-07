// 操作の案内：薄い白い指が、急須から上へ払う（割る）・下へ払う（出荷）を交互にやって見せる。
// 注いだことが少ない人には、3 つ目に「持って右へ傾けて注ぐ」も見せる。
// 遊び始めと、しばらく割る・出荷がないときに出す（docs/product/screens.md「遊ぶ画面」）
const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

/** 割る・出荷がこの時間ないと出す（ms） */
export const COACH_IDLE_MS = 5000;
/** 画面に触れてから、この時間は出さない（叩く・注ぐの最中に邪魔をしない） */
export const COACH_TOUCH_QUIET_MS = 1500;
/** 傾けて注いだ回数がこれに満たない人には、注ぐ案内も見せる */
export const COACH_POUR_UNTIL = 3;

export class Coach {
  private el = $('#coach');

  get shown() {
    return !this.el.hidden;
  }

  /** x・y は急須の中心の、#app の中での位置（px）。withPour なら注ぐ案内も入れる（1 周が長くなる） */
  show(x: number, y: number, withPour = false) {
    const el = this.el;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    if (!el.hidden) return;
    el.classList.toggle('with-pour', withPour);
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
