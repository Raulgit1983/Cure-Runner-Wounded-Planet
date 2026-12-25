import { clamp01, mix, smoothstep } from '../../core/random';

/**
 * Where the moon and the mountain stand in each shot, so that every one of them
 * is Mateo's sheet: the double tip in front of a moon a little wider than it.
 * All in degrees: `around` grows to the right, `up` from the level of the eye.
 */
export interface StageSet {
  moonAround: number;
  moonUp: number;
  moonSize: number;
  peakAround: number;
  /** Level of the foot of the mountain, and how tall it looks. */
  peakFoot: number;
  peakTall: number;
  /** Where the camera looks in this shot, to follow it on its way to the next one. */
  lookAround: number;
  lookUp: number;
}

type Shot = { portrait: StageSet; landscape: StageSet };
/** Behind the runner. */
const CHASE: Shot = {
  portrait: { moonAround: -33.6, moonUp: -5.4, moonSize: 10.4, peakAround: -31.6, peakFoot: -20, peakTall: 20, lookAround: -36.5, lookUp: -17.1 },
  landscape: { moonAround: -33.6, moonUp: -3.2, moonSize: 10.4, peakAround: -31.6, peakFoot: -17, peakTall: 19, lookAround: -39.8, lookUp: -8.5 }
};
/** Close to the hero, on the entry screen. */
const ENTRY: Shot = {
  portrait: { moonAround: -70.6, moonUp: -5.4, moonSize: 8.2, peakAround: -69, peakFoot: -18, peakTall: 17.4, lookAround: -72.8, lookUp: -15.6 },
  landscape: { moonAround: -65.5, moonUp: -0.4, moonSize: 7.4, peakAround: -64, peakFoot: -12, peakTall: 16.5, lookAround: -59.2, lookUp: -5.9 }
};
/** The whole world, in the opening and at the end. */
const WIDE: Shot = {
  portrait: { moonAround: -23.6, moonUp: 8.6, moonSize: 10.2, peakAround: -21.8, peakFoot: -5, peakTall: 22, lookAround: -22.6, lookUp: -3.3 },
  landscape: { moonAround: -36, moonUp: 1.2, moonSize: 9, peakAround: -34.4, peakFoot: -9.5, peakTall: 19, lookAround: -22.6, lookUp: -2.3 }
};

const keys = Object.keys(CHASE.portrait) as Array<keyof StageSet>;
const PORTRAIT_ASPECT = 0.56;
const LANDSCAPE_ASPECT = 1.7;

/** 0 while the camera rests in a shot, 1 while it flies between two. */
export const flight = (share: number) => smoothstep(0, 0.12, share) * smoothstep(1, 0.88, share);

/** Blends the three shots exactly as the camera does. Writes into `out`. */
export const setAt = (aspect: number, entry: number, away: number, out: StageSet) => {
  const sideways = smoothstep(PORTRAIT_ASPECT, LANDSCAPE_ASPECT, aspect);
  const close = smoothstep(0, 1, clamp01(entry));
  for (const key of keys) {
    out[key] = mix(mix(valueIn(CHASE, key, sideways), valueIn(ENTRY, key, sideways), close), valueIn(WIDE, key, sideways), away);
  }
  return out;
};
const valueIn = (shot: Shot, key: keyof StageSet, sideways: number) => mix(shot.portrait[key], shot.landscape[key], sideways);
export const emptySet = (): StageSet => ({ ...CHASE.portrait });
