import { PANEL_ARM_MS } from '@/game/systems/overlays/panelArming';

/**
 * A panel that comes by itself lands under a thumb that is still tapping to
 * jump. Its buttons answer only to a touch that began when the panel had been
 * there for a moment. The way out wants more: a pause in the tapping before it.
 * Milliseconds.
 */
export const ARM_MS = PANEL_ARM_MS + 300;
export const QUIET_MS = 400;
/** The click of a touch comes right after the finger goes up, on a slow phone too. */
const CLICK_MS = 350;

export const createTouchGuard = () => {
  const fingers = new Set<number>();
  let shownAt = Infinity;
  let touchedAt = -Infinity;
  let calm = false;
  /** Of a finger that was already down when the panel came: when it went up. */
  let oldUpAt = -Infinity;
  const armed = (now: number) => now - shownAt >= ARM_MS;
  return {
    show(now: number) {
      shownAt = now;
      oldUpAt = fingers.size ? Infinity : -Infinity;
    },
    /** Every touch, on the game or on the panel. */
    touch(now: number, finger = 0) {
      calm = now - touchedAt >= QUIET_MS;
      touchedAt = now;
      fingers.add(finger);
    },
    lift(now: number, finger = 0) {
      if (fingers.delete(finger) && !fingers.size && oldUpAt === Infinity) oldUpAt = now;
    },
    /**
     * `key`: from the keyboard. A click without any touch since the panel came
     * is a screen reader, or the end of a touch that is older than the panel.
     */
    accepts(now: number, key: boolean, afterPause = false) {
      if (key) return armed(now);
      if (touchedAt < shownAt) return armed(now) && now - oldUpAt > CLICK_MS;
      return armed(touchedAt) && (calm || !afterPause);
    }
  };
};
export type TouchGuard = ReturnType<typeof createTouchGuard>;

/** The guard hears every finger on the page, wherever it lands. */
export const listenToFingers = (guard: TouchGuard) => {
  const down = ({ pointerId }: PointerEvent) => guard.touch(performance.now(), pointerId);
  const up = ({ pointerId }: PointerEvent) => guard.lift(performance.now(), pointerId);
  window.addEventListener('pointerdown', down, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
  return () => {
    window.removeEventListener('pointerdown', down, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', up, true);
  };
};
