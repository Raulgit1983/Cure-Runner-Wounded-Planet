import { CHOMPER_RULES as R, type ChomperSnapshot } from '@/game/systems/boss/ChomperEncounter';

/**
 * The word that says "now", and the time a child needs to answer it. The rules
 * forgive a jump up to 0.35 s after the attack leaves; reading, deciding and
 * touching take longer than that. So the word comes a moment before the attack,
 * and whoever answers at once is not punished for being quick: his jump waits
 * for the first instant in which it is good.
 */
type Now = Pick<ChomperSnapshot, 'phase' | 'attack' | 'phaseElapsed' | 'grounded'>;

/** The cue comes this long before the attack. */
export const CUE_LEAD = 0.25;
/** A jump is good from here on, in seconds before the attack leaves. */
const GOOD_FROM = { 'low-wave': 0.03, 'bite-lunge': 0 } as const;

const leftOf = ({ phaseElapsed }: Now) => R.warningSeconds - phaseElapsed;

/** Seconds since the word came, or -1 while it has not. */
export const sinceCue = (s: Now) =>
  s.phase === 'attack' ? CUE_LEAD + s.phaseElapsed : s.phase === 'warning' && leftOf(s) <= CUE_LEAD ? CUE_LEAD - leftOf(s) : -1;

/** A tap now would be right, only a little early. */
export const isEarly = (s: Now) =>
  s.phase === 'warning' && s.grounded && s.attack !== 'high-burst' && sinceCue(s) >= 0 && leftOf(s) > GOOD_FROM[s.attack] + 1e-6;
