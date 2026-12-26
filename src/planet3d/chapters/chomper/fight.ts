import { CHOMPER_RULES as R, ChomperEncounter, type ChomperSnapshot } from '@/game/systems/boss/ChomperEncounter';

/**
 * One try at the encounter: the 2D game's rules as they are, and the notes that
 * Chomper had already given back. Who loses his energy keeps his notes: the next
 * try begins where the song was, and every child comes to its end.
 */
export type Fight = Pick<ChomperEncounter, 'start' | 'jump' | 'advance' | 'setPaused' | 'snapshot'>;

export const createFight = (kept = 0): Fight => {
  const rules = new ChomperEncounter();
  const snapshot = (): ChomperSnapshot => {
    const now = rules.snapshot();
    now.notes += kept;
    if (now.notes < R.notesToWin) return now;
    return { ...now, phase: 'won', projectile: null, noteAvailable: false };
  };
  const won = () => snapshot().phase === 'won';
  return {
    start: () => rules.start(),
    jump: () => !won() && rules.jump(),
    advance(seconds) {
      if (!won()) rules.advance(seconds);
    },
    setPaused: (paused) => rules.setPaused(paused),
    snapshot
  };
};
