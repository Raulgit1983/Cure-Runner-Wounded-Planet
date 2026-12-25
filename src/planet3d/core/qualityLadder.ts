/**
 * Adaptive quality, kept free of three so it can be tested. Steps go down in
 * the order a phone feels least: resolution, miniature blur, cast shadow, then
 * bloom resolution. Never up again in the same session, to avoid oscillation.
 */
export type QualityTier = 'high' | 'medium' | 'low';

export interface QualitySettings {
  maxPixelRatio: number;
  tiltShift: boolean;
  castShadow: boolean;
  /** Fraction of the drawing buffer given to the bloom pass (it halves again). */
  bloomScale: number;
  particles: number;
}

export const QUALITY_LADDER: readonly QualitySettings[] = [
  { maxPixelRatio: 2, tiltShift: true, castShadow: true, bloomScale: 1, particles: 1 },
  { maxPixelRatio: 1.5, tiltShift: true, castShadow: true, bloomScale: 1, particles: 1 },
  { maxPixelRatio: 1.5, tiltShift: false, castShadow: true, bloomScale: 1, particles: 0.8 },
  { maxPixelRatio: 1.25, tiltShift: false, castShadow: false, bloomScale: 0.75, particles: 0.6 },
  { maxPixelRatio: 1, tiltShift: false, castShadow: false, bloomScale: 0.5, particles: 0.45 }
];

const TIER_LEVEL: Record<QualityTier, number> = { high: 0, medium: 2, low: 4 };

/** Above this average the frame is late on a 60 Hz screen. */
const SLOW_FRAME_MS = 21.5;
const WINDOW_FRAMES = 50;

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
  let level = Math.min(Math.max(0, initialLevel), QUALITY_LADDER.length - 1);
  let pinned = false;
  let frames = 0;
  let total = 0;
  // The first window after a start or a change carries compile and upload cost.
  let warmup = 30;

  const rest = () => {
    frames = 0;
    total = 0;
    warmup = 30;
  };

  return {
    get level() {
      return level;
    },
    get settings() {
      return QUALITY_LADDER[level];
    },
    sample(frameMs) {
      if (pinned || level >= QUALITY_LADDER.length - 1) return false;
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
      if (average <= SLOW_FRAME_MS) return false;
      level += 1;
      rest();
      return true;
    },
    pin(tier) {
      pinned = tier !== null;
      if (tier) level = TIER_LEVEL[tier];
      rest();
    },
    rest
  };
};
