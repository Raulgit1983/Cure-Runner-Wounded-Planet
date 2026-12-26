/**
 * Who keeps a finger down over the ending sees it run ahead of its song. It is
 * never for good: when he lifts it, the picture waits until the song has caught
 * up. Tapping, or a thumb that rests a moment, changes nothing. Seconds.
 */
/** The ending is not to be hurried before this: he was tapping for the last note. */
export const HURRY_AFTER = 2;
export const HURRY_HOLD = 2;
const FASTER = 5;
/** So slowly goes the picture while it waits for the song. */
const WAITING = 0.4;

export const createHurry = () => {
  /** How long the finger has been down, or -1 while there is none. */
  let held = -1;
  let ahead = 0;
  return {
    /** The picture is this far in front of the song. */
    get ahead() {
      return ahead;
    },
    press(since: number) {
      if (since > HURRY_AFTER) held = 0;
    },
    release() {
      held = -1;
    },
    reset() {
      held = -1;
      ahead = 0;
    },
    /** How far the picture goes on in `seconds`. */
    step(seconds: number) {
      if (held >= 0) held += seconds;
      const lead = held >= HURRY_HOLD ? seconds * (FASTER - 1) : -Math.min(ahead, seconds * (1 - WAITING));
      ahead += lead;
      return seconds + lead;
    }
  };
};
