/**
 * What appears by itself lands under a thumb that is still tapping. One rule
 * for every panel, card and poster of the journey: it answers only to a touch
 * that began once it had been there for a moment. A touch that comes too early
 * does nothing, and the next one must keep a little distance from it: whoever
 * is tapping to hurry something never chooses by accident, and whoever taps
 * again because nothing happened is heard.
 */
export interface Waits {
  /** How long it must have been there. */
  readonly first: number;
  /** From a touch that came too early to the next one, finger down to finger down. 0: it costs nothing. */
  readonly again: number;
}

export const APPEARED: Waits = { first: 600, again: 550 };
/** It came because he asked for it: only the second half of a double tap is held back. */
export const ASKED_FOR: Waits = { first: 350, again: 0 };

/** The click of a touch comes with its end, or on some phones a moment later. */
const CLICK_AFTER_MS = 300;

export class TouchArming {
  private readyAt = Number.POSITIVE_INFINITY;
  /** Whether a finger has gone down here since it appeared, and whether the last one was in time. */
  private pressed = false;
  private inTime = false;
  /** The clicks up to here belong to a touch that did not count. */
  private deafUntil = Number.NEGATIVE_INFINITY;

  constructor(private readonly waits = APPEARED) {}

  show(now: number) {
    this.readyAt = now + this.waits.first;
    this.pressed = this.inTime = false;
    this.deafUntil = Number.NEGATIVE_INFINITY;
  }

  /** Only now is it really on the glass: a slow phone may take its time to draw it. */
  seen(now: number) {
    this.atLeast(now + this.waits.first);
  }

  hide() {
    this.show(Number.POSITIVE_INFINITY);
  }

  /** A finger, a button of the mouse or a key goes down. */
  press(now: number) {
    this.pressed = true;
    this.inTime = this.left(now) <= 0;
    // A busy phone tells of the click of the touch before after this one began.
    if (this.inTime) this.deafUntil = Math.min(this.deafUntil, now);
    else if (this.waits.again) this.atLeast(now + this.waits.again);
  }

  /** And up, or it is still held. */
  lift(now: number) {
    if (this.inTime) return;
    this.deafUntil = now + CLICK_AFTER_MS;
    // It was down since before this appeared: the moment begins with its end.
    if (!this.pressed && this.waits.again) this.atLeast(now + this.waits.first);
  }

  /** How long until a touch counts. */
  left(now: number) {
    return this.readyAt - now;
  }

  /** Does a click of this time count? A screen reader clicks without a touch. */
  accepts(now: number) {
    return this.left(now) <= 0 && now > this.deafUntil;
  }

  private atLeast(time: number) {
    if (Number.isFinite(this.readyAt)) this.readyAt = Math.max(this.readyAt, time);
  }
}

export interface Arming {
  /** `node` has just appeared. */
  show(): void;
  hide(): void;
  /** Whether a touch counts by now: for what is touched outside of `node`. */
  readonly ready: boolean;
}

const PRESSING = new Set(['Enter', ' ']);

/**
 * Holds the rule over everything that can be pressed inside `node`. While a
 * touch would not count, `data-waiting` is on it and its buttons are dimmed.
 */
export const armPanel = (node: HTMLElement, waits = APPEARED): Arming => {
  const arming = new TouchArming(waits);
  let timer = 0;
  const tell = () => {
    window.clearTimeout(timer);
    const left = arming.left(performance.now());
    node.toggleAttribute('data-waiting', left > 0);
    if (left > 0 && Number.isFinite(left)) timer = window.setTimeout(tell, left);
  };
  // The time of the touch itself: a busy phone may hear of it much later.
  const down = ({ timeStamp }: Event) => {
    arming.press(timeStamp);
    tell();
  };
  const up = ({ timeStamp }: Event) => {
    arming.lift(timeStamp);
    tell();
  };
  const key = (event: KeyboardEvent) => {
    if (!PRESSING.has(event.key)) return;
    // A key that is held repeats itself: that is not a new touch.
    if (event.type === 'keydown' && !event.repeat) down(event);
    else up(event);
  };
  let listening: AbortController | null = null;
  const hide = () => {
    listening?.abort();
    listening = null;
    arming.hide();
    window.clearTimeout(timer);
  };
  // First of all: no button, and nothing around it, hears a click that does not count.
  node.addEventListener(
    'click',
    (event) => {
      if (arming.accepts(event.timeStamp)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true }
  );
  return {
    show() {
      hide();
      arming.show(performance.now());
      const mine = new AbortController();
      listening = mine;
      // Two pictures later the first one with it has been drawn.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (mine !== listening) return;
          arming.seen(performance.now());
          tell();
        })
      );
      tell();
      const options = { capture: true, signal: mine.signal };
      window.addEventListener('pointerdown', down, options);
      window.addEventListener('pointerup', up, options);
      window.addEventListener('pointercancel', up, options);
      window.addEventListener('keydown', key, options);
      window.addEventListener('keyup', key, options);
    },
    hide,
    get ready() {
      return arming.accepts(performance.now());
    }
  };
};
