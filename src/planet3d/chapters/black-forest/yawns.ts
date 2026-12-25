import {
  YAWN_CLOSING_SECONDS,
  YAWN_IDLE_MAX_SECONDS,
  YAWN_IDLE_MIN_SECONDS,
  YAWN_OPEN_HOLD_SECONDS,
  YAWN_OPENING_SECONDS
} from '@/game/systems/backdrop/blackForestYawn';
import { between, clamp01, smoothstep, type Random } from '../../core/random';

/**
 * "Yawns randomly", Mateo wrote beside the mouth. The seconds are the ones of
 * the 2D forest. One rule is added for the run: a yawn is over before the next
 * thing to jump arrives, so nothing distracts from it.
 */
export interface Yawn {
  /** 0 = closed, 1 = wide open. */
  readonly open: number;
  /** Seconds since it began to breathe out, or -1. */
  readonly breath: number;
  update(seconds: number, hazardInSeconds: number, calm: boolean): void;
  /** He comes into view: often, not always, that makes it sleepy at once. */
  meet(): void;
  rest(): void;
}

export const YAWN_SECONDS = YAWN_OPENING_SECONDS + YAWN_OPEN_HOLD_SECONDS + YAWN_CLOSING_SECONDS;
/** The last beat before a hazard stays quiet. */
const QUIET_SECONDS = 0.6;
/** How long the warm breath hangs in the air. */
export const BREATH_SECONDS = 2.6;

export const createYawn = (random: Random): Yawn => {
  const gap = () => between(random, YAWN_IDLE_MIN_SECONDS, YAWN_IDLE_MAX_SECONDS);
  let waiting = gap() * random();
  /** Seconds into the yawn, -1 while the mouth is closed. */
  let into = -1;
  let since = BREATH_SECONDS;
  return {
    get open() {
      if (into < 0) return 0;
      const opened = smoothstep(0, YAWN_OPENING_SECONDS, into);
      return opened * (1 - smoothstep(YAWN_SECONDS - YAWN_CLOSING_SECONDS, YAWN_SECONDS, into));
    },
    get breath() {
      return since < BREATH_SECONDS ? since : -1;
    },
    update(seconds, hazardInSeconds, calm) {
      since += seconds;
      if (calm) {
        into = -1;
        return;
      }
      if (into >= 0) {
        const before = into;
        into += seconds;
        if (before < YAWN_OPENING_SECONDS && into >= YAWN_OPENING_SECONDS) since = 0;
        if (into >= YAWN_SECONDS) {
          into = -1;
          waiting = gap();
        }
        return;
      }
      waiting -= seconds;
      if (waiting <= 0 && hazardInSeconds > YAWN_SECONDS + QUIET_SECONDS) into = 0;
    },
    meet() {
      if (into < 0 && random() < 0.75) waiting = 0.45 + random() * 0.5;
    },
    rest() {
      into = -1;
      since = BREATH_SECONDS;
      waiting = gap();
    }
  };
};

/** The one long yawn of the ending, by seconds into it. */
export const LONG_YAWN = { from: 4.4, open: 5.3, until: 7.6, closed: 8.6 };
export const longYawn = (finale: number, calm = false) =>
  // In reduced motion the mouth takes its time: its light simply grows.
  smoothstep(LONG_YAWN.from, calm ? LONG_YAWN.open + 1.4 : LONG_YAWN.open, finale) * (1 - 0.86 * smoothstep(LONG_YAWN.until, LONG_YAWN.closed, finale));

/** Breathing of the whole forest: in for two beats, out for two. */
export const breathing = (beats: number, phase: number) => Math.sin(((beats / 4 + phase * 0.12) % 1) * Math.PI * 2);

/** A plant that opens goes a little too far and settles, like a spring. */
export const springy = (open: number) => clamp01(open) + 0.16 * Math.sin(clamp01(open) * Math.PI) * clamp01(open);
