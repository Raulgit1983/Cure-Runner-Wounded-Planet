import { prefersReducedMotion } from '@/ui/reducedMotion';

/** One tiny tick when a hazard hits, on phones that have it. Never required. */
export const vibrateOnHit = () => {
  if (typeof navigator === 'undefined' || prefersReducedMotion()) return;
  navigator.vibrate?.(15);
};
