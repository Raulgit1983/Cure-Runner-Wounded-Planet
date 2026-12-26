import { CHOMPER_RULES as R, type ChomperSnapshot } from '@/game/systems/boss/ChomperEncounter';
import { HERO_HEIGHT } from '../../content/worldConfig';

/**
 * From the 2D arena's pixels to the world. One scale for both directions, so
 * what the eye judges is what the rules test. Chomper stands ahead, at +x.
 */
const HERO_PIXELS = 88;
export const SCALE = HERO_HEIGHT / HERO_PIXELS;
export const aheadOf = (x: number) => (R.heroX - x) * SCALE;
export const heightOf = (y: number) => (R.groundY - y) * SCALE;

export const CYCLE_SECONDS = R.warningSeconds + R.attackSeconds + R.recoverySeconds;
const CYCLE_BEATS = 8;
/** The attack answers on this beat of the first bar, exactly. */
const ATTACK_BEAT = 2;

export const elapsedInCycle = ({ phase, phaseElapsed }: Pick<ChomperSnapshot, 'phase' | 'phaseElapsed'>) =>
  phase === 'attack'
    ? R.warningSeconds + phaseElapsed
    : phase === 'recovery'
      ? R.warningSeconds + R.attackSeconds + phaseElapsed
      : phaseElapsed;

/** The song follows the encounter: one cycle is two bars. */
export const songBeat = (snapshot: Pick<ChomperSnapshot, 'phase' | 'phaseElapsed' | 'cycle'>) =>
  snapshot.cycle * CYCLE_BEATS +
  ATTACK_BEAT +
  ((elapsedInCycle(snapshot) - R.warningSeconds) * CYCLE_BEATS) / CYCLE_SECONDS;

/**
 * Where the song takes what was caught at `beats`. Every note Chomper gives back
 * is written on a beat, so that is where it is heard: on the next one.
 */
export const noteBeat = (beats: number) => Math.ceil(beats - 1e-6);

/** The bar in which his song begins: the sixth note has had two beats by then. */
export const songStart = (beats: number) => Math.ceil(Math.max(beats / 4 + 0.5, (noteBeat(beats) + 2) / 4)) * 4;
