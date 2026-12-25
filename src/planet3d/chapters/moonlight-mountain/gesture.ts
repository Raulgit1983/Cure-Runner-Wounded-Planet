import { clamp01, smoothstep } from '../../core/random';

/**
 * The mountain's own gesture in the ending, as numbers. Pure: everything comes
 * from the seconds since the ending began, so a player who hurries it only sees
 * it sooner. The crystals lean their mirrors to the moon, light runs from
 * crystal to crystal around the ball, climbs both sides of the mountain, fills
 * the notch between the two tips, and the moon rises a little and beats.
 */
export interface Gesture {
  /** 0..1: how far the crystals lean to the moon. */
  tip: number;
  /** Radians the light has run from the hero, and the strength of its crest. */
  front: number;
  crest: number;
  /** 0..1: what the light has not reached yet waits in half dark. */
  hush: number;
  /** 0..1.2: height of the light on the mountain. */
  climb: number;
  /** 0..1: moonlight in the notch. */
  notch: number;
  /** 0..1: how far the moon has risen. */
  rise: number;
  /** 0..1: the pencil rays around the crystals. */
  rays: number;
}

export const restingGesture = (): Gesture => ({ tip: 0, front: 0, crest: 0, hush: 0, climb: 0, notch: 0, rise: 0, rays: 0 });

const RUN = { from: 2.1, to: 4.8 };
const CLIMB = { from: 4.4, to: 6 };
const FILL = { from: 5.7, to: 6.9 };
const RISE = { from: 6.2, to: 8.6 };

/** Writes the picture at `seconds` into `out`. `calm`: the same places, by fading instead of moving. */
export const gestureAt = (seconds: number, calm: boolean, out: Gesture): Gesture => {
  const run = clamp01((seconds - RUN.from) / (RUN.to - RUN.from));
  out.tip = calm ? 0 : smoothstep(0.7, 2.3, seconds);
  out.hush = smoothstep(0, 0.6, seconds) * (calm ? 0 : 0.55) * (1 - smoothstep(0.97, 1, run));
  out.front = run * run * (3 - 2 * run) * (Math.PI + 0.7);
  out.crest = calm ? 0 : Math.sin(Math.PI * run) ** 0.5 * (run > 0 && run < 1 ? 1 : 0);
  // Without movement the whole mountain simply brightens.
  const climb = smoothstep(CLIMB.from, CLIMB.to, seconds);
  out.climb = climb * 1.2;
  out.notch = smoothstep(FILL.from, FILL.to, seconds);
  out.rise = calm ? 0 : smoothstep(RISE.from, RISE.to, seconds);
  out.rays = smoothstep(FILL.from + 0.6, FILL.to + 0.8, seconds);
  return out;
};

/** 1 on the first beat of a bar, less on the others, gone before the next one. */
export const moonBeat = (beats: number, meter: number, calm: boolean) => {
  const inBar = ((beats % meter) + meter) % meter;
  // Reduced motion: one slow swell per bar, and half as strong.
  if (calm) return 0.4 * (0.5 + 0.5 * Math.cos((inBar / meter) * Math.PI * 2));
  const since = inBar % 1;
  const strength = inBar < 1 ? 1 : 0.4;
  // Opens in a tenth of a beat, not at once: it breathes, it never flashes.
  return strength * smoothstep(0, 0.1, since) * (1 - smoothstep(0.08, 0.85, since));
};
