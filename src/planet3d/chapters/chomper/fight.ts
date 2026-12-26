import { CHOMPER_RULES as R, ChomperEncounter, type ChomperSnapshot } from '@/game/systems/boss/ChomperEncounter';

/**
 * One try at the encounter: the 2D game's rules as they are, and the notes that
 * Chomper had already given back. Who loses his energy keeps his notes: the next
 * try begins where the song was, and every child comes to its end.
 */
export type Fight = Pick<ChomperEncounter, 'start' | 'jump' | 'advance' | 'setPaused' | 'snapshot'> & {
  /** Back from a pause in the middle of a danger: nothing can hit him yet. */
  readonly guarded: boolean;
};

/** As long as in the worlds (a test holds the two together); their rules are not loaded here. */
export const GRACE_SECONDS = 1.5;
/** As in the rules: a phone that slept does not live a whole attack in one step. */
const LONGEST_STEP = 0.1;

export const createFight = (kept = 0): Fight => {
  const rules = new ChomperEncounter();
  let paused = false;
  /**
   * The moment the worlds give after «Seguir». While it lasts the rules' own
   * protection is held up, so they judge everything else as always and the song
   * stays on its beat. `hurt` is what was left of the protection after a real hit.
   */
  let guarded = false;
  let grace = 0;
  let hurt = 0;
  const snapshot = (): ChomperSnapshot => {
    const now = rules.snapshot();
    now.notes += kept;
    if (guarded) now.invulnerability = hurt;
    if (now.notes < R.notesToWin) return now;
    return { ...now, phase: 'won', projectile: null, noteAvailable: false };
  };
  const won = () => snapshot().phase === 'won';
  return {
    get guarded() {
      return guarded;
    },
    start: () => rules.start(),
    jump: () => !won() && rules.jump(),
    advance(seconds) {
      if (won() || paused) return;
      if (guarded) {
        const lived = Math.min(seconds, LONGEST_STEP);
        grace -= lived;
        hurt = Math.max(0, hurt - lived);
        // An attack never becomes a danger while it is passing through him.
        guarded = grace > 0 || rules.snapshot().phase === 'attack';
        rules['invulnerability'] = guarded ? 1 : hurt;
      }
      rules.advance(seconds);
    },
    setPaused(on) {
      const { phase, invulnerability } = rules.snapshot();
      if (paused && !on && (phase === 'warning' || phase === 'attack')) {
        if (!guarded) hurt = invulnerability;
        guarded = true;
        grace = GRACE_SECONDS;
      }
      paused = on;
      rules.setPaused(on);
    },
    snapshot
  };
};
