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
}

type Shot = { portrait: StageSet; landscape: StageSet };
/** Behind the runner. */
const CHASE: Shot = {
  portrait: { moonAround: -33.6, moonUp: -5.4, moonSize: 10.4, peakAround: -31.6, peakFoot: -20, peakTall: 20 },
  landscape: { moonAround: -33.6, moonUp: -3.2, moonSize: 10.4, peakAround: -31.6, peakFoot: -17, peakTall: 19 }
};
/** Close to the hero, on the entry screen. */
const ENTRY: Shot = {
  portrait: { moonAround: -70.6, moonUp: -5.4, moonSize: 8.2, peakAround: -69, peakFoot: -18, peakTall: 17.4 },
  landscape: { moonAround: -62.5, moonUp: -0.6, moonSize: 7.6, peakAround: -61, peakFoot: -13, peakTall: 17 }
};
/** The whole world, in the opening and at the end. */
const WIDE: Shot = {
  portrait: { moonAround: -23.6, moonUp: 8.6, moonSize: 10.2, peakAround: -21.8, peakFoot: -5, peakTall: 22 },
  landscape: { moonAround: -36, moonUp: 1.5, moonSize: 9, peakAround: -34.4, peakFoot: -13, peakTall: 20 }
};

const keys = Object.keys(CHASE.portrait) as Array<keyof StageSet>;
const PORTRAIT_ASPECT = 0.56;
const LANDSCAPE_ASPECT = 1.7;

/** Blends the three shots exactly as the camera does. Writes into `out`. */
export const setAt = (aspect: number, entry: number, away: number, out: StageSet) => {
  const sideways = smoothstep(PORTRAIT_ASPECT, LANDSCAPE_ASPECT, aspect);
  const close = smoothstep(0, 1, clamp01(entry));
  for (const key of keys) {
    const at = (shot: Shot) => mix(shot.portrait[key], shot.landscape[key], sideways);
    out[key] = mix(mix(at(CHASE), at(ENTRY), close), at(WIDE), away);
  }
  return out;
};
export const emptySet = (): StageSet => ({ ...CHASE.portrait });
