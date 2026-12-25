import { CHOMPER_RULES as R, type ChomperSnapshot } from '@/game/systems/boss/ChomperEncounter';

/** Jumps on the cue and for the note, once each. Debug handle and tests only. */
export const createCueBot = () => {
  let done = '';
  return (s: ChomperSnapshot): boolean => {
    const key = `${s.cycle}:${s.phase}`;
    if (done === key || !s.grounded) return false;
    const attack = s.phase === 'attack' && s.attack !== 'high-burst' && s.phaseElapsed >= 0.1;
    const note = s.phase === 'recovery' && s.noteAvailable && s.phaseElapsed >= 0.4 && s.phaseElapsed < R.recoverySeconds - 1;
    if (!attack && !note) return false;
    done = key;
    return true;
  };
};
