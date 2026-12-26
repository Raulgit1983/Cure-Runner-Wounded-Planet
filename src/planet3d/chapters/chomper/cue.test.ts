import { describe, expect, it } from 'vitest';
import { CHOMPER_RULES as R, ChomperEncounter, type ChomperAttack } from '@/game/systems/boss/ChomperEncounter';
import { CUE_LEAD, isEarly, sinceCue } from './cue';

const STEP = 1 / 60;

/** One touch `after` the word came, in the game's own order: is he hit? */
const hitBy = (attack: ChomperAttack, after: number | null, presses = 1) => {
  const rules = new ChomperEncounter();
  rules.start();
  let s = rules.snapshot();
  // Untouched as far as this attack: he jumps well inside each earlier one.
  while (s.attack !== attack) {
    if (s.phase === 'attack' && s.attack !== 'high-burst' && s.phaseElapsed >= 0.1 && s.grounded) rules.jump();
    rules.advance(STEP);
    s = rules.snapshot();
  }
  const { lives } = s;
  let waits = false;
  let left = presses;
  while (s.phase !== 'recovery') {
    if (waits && !isEarly(s)) {
      waits = false;
      rules.jump();
    }
    if (after !== null && left > 0 && sinceCue(s) >= after - 1e-9) {
      left -= 1;
      if (isEarly(s)) waits = true;
      else rules.jump();
    }
    rules.advance(STEP);
    s = rules.snapshot();
  }
  return s.lives < lives;
};

describe('the word that says now', () => {
  it('leaves a child the time to read it, decide and touch', () => {
    for (const attack of ['low-wave', 'bite-lunge'] as const) {
      for (let after = 0; after <= CUE_LEAD + 0.35 + 1e-9; after += 0.025) {
        expect(hitBy(attack, after), `${attack}, ${after.toFixed(3)} s after the word`).toBe(false);
      }
    }
  });

  it('forgives a quick double touch', () => {
    for (const attack of ['low-wave', 'bite-lunge'] as const) expect(hitBy(attack, 0, 2), attack).toBe(false);
  });

  it('is still a jump that has to be made', () => {
    expect(hitBy('low-wave', null)).toBe(true);
    expect(hitBy('bite-lunge', null)).toBe(true);
    expect(hitBy('high-burst', null)).toBe(false);
  });

  it('holds nothing before the word, in the air, or under the high discharge', () => {
    const now = { phase: 'warning', attack: 'low-wave', phaseElapsed: R.warningSeconds - CUE_LEAD / 2, grounded: true } as const;
    expect(isEarly(now)).toBe(true);
    expect(isEarly({ ...now, grounded: false })).toBe(false);
    expect(isEarly({ ...now, attack: 'high-burst' })).toBe(false);
    expect(isEarly({ ...now, phaseElapsed: R.warningSeconds - CUE_LEAD - 0.05 })).toBe(false);
    expect(isEarly({ ...now, phase: 'recovery' })).toBe(false);
  });
});
