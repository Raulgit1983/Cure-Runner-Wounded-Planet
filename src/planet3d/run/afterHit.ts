import { smoothstep } from '../core/random';

/**
 * After a hit nothing can hit him for a moment, and it shows: his colours go down
 * and come softly back, like the lights he lost. He stays whole. In reduced motion
 * they only stay down. `left` is what remains of that moment, in seconds.
 */
const DEEP = 0.85;
const WAVES_PER_SECOND = 2.2;

export const shadeAfterHit = (left: number, calm: boolean) => {
  const share = smoothstep(0.05, 0.35, left);
  const wave = calm ? 0.6 : 0.62 + 0.38 * Math.cos(left * WAVES_PER_SECOND * Math.PI * 2);
  return 1 - DEEP * share * wave;
};
