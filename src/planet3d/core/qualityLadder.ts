/**
 * Adaptive quality, kept free of three so it can be tested. Steps go down in
 * the order a phone feels least: resolution, miniature blur, multisampling and
 * cast shadow, then bloom resolution.
 *
 * A slow picture is not always a slow phone: with the battery saver on, a
 * browser may simply draw 30 times a second however light the scene is. So
 * every step has to pay for itself. If two in a row change nothing, the picture
 * gets its quality back and the ladder rests until things become much worse.
 */
export type QualityTier = 'high' | 'medium' | 'low';

export interface QualitySettings {
  maxPixelRatio: number;
  /** Multisampling of the scene, the largest memory cost on a phone GPU. */
  samples: number;
  tiltShift: boolean;
  castShadow: boolean;
  /** Fraction of the drawing buffer given to the bloom pass (it halves again). */
  bloomScale: number;
  particles: number;
  /** Passed to the world: 0 = everything; 1 = no ink on small plants, one layer of strokes, no hero in the slate; 2 = also no extras and no hero in the mirrors. */
  detail: 0 | 1 | 2;
}

export const QUALITY_LADDER: readonly QualitySettings[] = [
  { maxPixelRatio: 2, samples: 4, tiltShift: true, castShadow: true, bloomScale: 1, particles: 1, detail: 0 },
  { maxPixelRatio: 1.5, samples: 4, tiltShift: true, castShadow: true, bloomScale: 1, particles: 1, detail: 0 },
  { maxPixelRatio: 1.5, samples: 2, tiltShift: false, castShadow: true, bloomScale: 1, particles: 0.8, detail: 1 },
  { maxPixelRatio: 1.25, samples: 2, tiltShift: false, castShadow: false, bloomScale: 0.75, particles: 0.6, detail: 2 },
  { maxPixelRatio: 1.25, samples: 0, tiltShift: false, castShadow: false, bloomScale: 0.5, particles: 0.45, detail: 2 }
];

const TIER_LEVEL: Record<QualityTier, number> = { high: 0, medium: 2, low: 4 };

/** Above this average the frame is late on a 60 Hz screen. */
const SLOW_FRAME_MS = 21.5;
const WINDOW_FRAMES = 50;
/** A step that saves less than this share of the frame did not help. */
const WORTH_IT = 0.12;
/** Steps tried without any gain before giving the quality back. */
const PATIENCE = 2;
/** After giving up, only this much slower than then starts it again. */
const MUCH_WORSE = 1.4;

export interface QualityLadder {
  readonly level: number;
  readonly settings: QualitySettings;
  /** Feed a real frame time. Returns true when the level has just changed. */
  sample(frameMs: number): boolean;
  /** Pin a tier (debug) or return to automatic with null. */
  pin(tier: QualityTier | null): void;
  /** Forget the current window, after a pause or a tab switch. */
  rest(): void;
}

export const createQualityLadder = (initialLevel = 0): QualityLadder => {
  const last = QUALITY_LADDER.length - 1;
  let level = Math.min(Math.max(0, initialLevel), last);
  let pinned = false;
  let frames = 0;
  let total = 0;
  // The first window after a start or a change carries compile and upload cost.
  let warmup = 30;
  /** The last level that was worth its step, and the frame time measured there. */
  let base = { level, average: 0 };
  /** Set once stepping down proved useless: the frame time it accepted. */
  let accepted = 0;

  const rest = () => {
    frames = 0;
    total = 0;
    warmup = 30;
  };

  const goTo = (next: number) => {
    level = next;
    rest();
    return true;
  };

  return {
    get level() {
      return level;
    },
    get settings() {
      return QUALITY_LADDER[level];
    },
    sample(frameMs) {
      if (pinned) return false;
      if (warmup > 0) {
        warmup -= 1;
        return false;
      }
      // One very long frame is a hiccup, not a slow phone.
      total += Math.min(frameMs, 120);
      frames += 1;
      if (frames < WINDOW_FRAMES) return false;
      const average = total / frames;
      frames = 0;
      total = 0;

      if (level > base.level) {
        if (average > SLOW_FRAME_MS && average > base.average * (1 - WORTH_IT)) {
          if (level - base.level < PATIENCE && level < last) return goTo(level + 1);
          accepted = average;
          return goTo(base.level);
        }
        base = { level, average };
      }
      if (average <= Math.max(SLOW_FRAME_MS, accepted * MUCH_WORSE) || level >= last) return false;
      accepted = 0;
      base = { level, average };
      return goTo(level + 1);
    },
    pin(tier) {
      pinned = tier !== null;
      if (tier) level = TIER_LEVEL[tier];
      base = { level, average: 0 };
      accepted = 0;
      rest();
    },
    rest
  };
};
