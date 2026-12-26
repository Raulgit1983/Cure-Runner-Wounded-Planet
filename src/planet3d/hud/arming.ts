/**
 * What appears by itself lands under a thumb that is still tapping. One rule
 * for every panel, card and poster of the journey: it answers only to a touch
 * that began after it had been there, untouched, for a moment. A touch that
 * comes too early does nothing and starts that moment again, so whoever is
 * still tapping to hurry something never chooses by accident.
 */
export const QUIET_MS = 600;

export class TouchArming {
  /** When it appeared, or the last touch that came too early. */
  private since = Number.POSITIVE_INFINITY;
  /** Whether the last touch began in time. One from before it appeared did not. */
  private inTime = false;

  constructor(private readonly quiet = QUIET_MS) {}

  show(now: number) {
    this.since = now;
    this.inTime = false;
  }

  /** Only now is it really on the glass: a slow phone may take its time to draw it. */
  seen(now: number) {
    this.again(now);
  }

  hide() {
    this.show(Number.POSITIVE_INFINITY);
  }

  /** A finger, a button of the mouse or a key goes down. */
  press(now: number) {
    this.inTime = this.accepts(now);
    if (!this.inTime) this.again(now);
  }

  /** And up, or it is still held. If it began too early, the moment begins now. */
  lift(now: number) {
    if (!this.inTime) this.again(now);
  }

  /** Does a touch, or a click, of this time count? A screen reader clicks without a touch. */
  accepts(now: number) {
    return now - this.since >= this.quiet;
  }

  /** Never backwards: a busy phone tells of the clicks after the touches that came later. */
  private again(now: number) {
    if (Number.isFinite(this.since)) this.since = Math.max(this.since, now);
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

/** Holds the rule over everything that can be pressed inside `node`. */
export const armPanel = (node: HTMLElement, quiet = QUIET_MS): Arming => {
  const arming = new TouchArming(quiet);
  // The time of the touch itself: a busy phone may hear of it much later.
  const down = ({ timeStamp }: Event) => arming.press(timeStamp);
  const up = ({ timeStamp }: Event) => arming.lift(timeStamp);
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
      requestAnimationFrame(() => requestAnimationFrame(() => mine === listening && arming.seen(performance.now())));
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
