import { PANEL_ARM_MS } from '@/game/systems/overlays/panelArming';

/**
 * A panel that comes by itself lands under a thumb that is still tapping to
 * jump. Its buttons answer only to a touch that is new: it began when the panel
 * had been there for a moment, and after a pause in the tapping. Milliseconds.
 */
export const ARM_MS = PANEL_ARM_MS + 300;
export const QUIET_MS = 400;

export const createTouchGuard = () => {
  let shownAt = Infinity;
  let touchedAt = -Infinity;
  let fresh = false;
  const armed = (now: number) => now - shownAt >= ARM_MS;
  return {
    show(now: number) {
      shownAt = now;
      fresh = false;
    },
    /** Every touch, on the game or on the panel. */
    touch(now: number) {
      fresh = armed(now) && now - touchedAt >= QUIET_MS;
      touchedAt = now;
    },
    /** `key`: from the keyboard. Without any touch since the panel came, it is a screen reader. */
    accepts: (now: number, key: boolean) => (key || touchedAt < shownAt ? armed(now) : fresh)
  };
};
