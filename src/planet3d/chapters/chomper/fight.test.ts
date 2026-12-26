import { describe, expect, it } from 'vitest';
import { CHOMPER_RULES as R, type ChomperSnapshot } from '@/game/systems/boss/ChomperEncounter';
import { createCueBot } from './bot';
import { createFight, type Fight } from './fight';

const STEP = 1 / 60;
const play = (fight: Fight, until: (s: ChomperSnapshot) => boolean, bot = true) => {
  const jumps = createCueBot();
  fight.start();
  for (let i = 0; i < 60 * 60 && !until(fight.snapshot()); i += 1) {
    if (bot && jumps(fight.snapshot())) fight.jump();
    fight.advance(STEP);
  }
  return fight.snapshot();
};
const over = ({ phase }: ChomperSnapshot) => phase === 'won' || phase === 'lost';

describe('one more try', () => {
  it('begins with all the energy and the notes he already had', () => {
    const first = play(createFight(), ({ notes }) => notes === 2);
    const next = createFight(first.notes);
    expect(next.snapshot()).toMatchObject({ phase: 'ready', lives: R.lives, notes: 2 });
    expect(play(next, over, false)).toMatchObject({ phase: 'lost', lives: 0, notes: 2 });
  });

  it('ends with the sixth note, whichever try it comes in', () => {
    for (let kept = 0; kept < R.notesToWin; kept += 1) {
      const fight = createFight(kept);
      const end = play(fight, over);
      expect(end).toMatchObject({ phase: 'won', notes: R.notesToWin, projectile: null, noteAvailable: false });
      expect(end.cycle).toBe(R.notesToWin - kept - 1);
      fight.advance(1);
      expect(fight.jump()).toBe(false);
      expect(fight.snapshot()).toMatchObject({ phase: 'won', notes: R.notesToWin });
    }
  });
});
