import { describe, expect, it } from 'vitest';
import { CHOMPER_RULES as R, type ChomperSnapshot } from '@/game/systems/boss/ChomperEncounter';
import { GRACE_SECONDS as WORLD_GRACE_SECONDS } from '../../game/runModel';
import { createCueBot } from './bot';
import { createFight, GRACE_SECONDS, type Fight } from './fight';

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

describe('back from a pause', () => {
  /** Stops at a point of a phase, goes on, never jumps. Seconds until he loses energy. */
  const hitAfter = (phase: 'warning' | 'attack', cycle: number, at: number) => {
    const fight = createFight();
    const bot = createCueBot();
    fight.start();
    const there = () => fight.snapshot().phase === phase && fight.snapshot().cycle === cycle && fight.snapshot().phaseElapsed >= at;
    while (!there()) {
      if (bot(fight.snapshot())) fight.jump();
      fight.advance(STEP);
    }
    const before = fight.snapshot();
    fight.setPaused(true);
    fight.advance(1);
    expect(fight.snapshot()).toMatchObject({ phaseElapsed: before.phaseElapsed, lives: before.lives });
    fight.setPaused(false);
    let time = 0;
    while (fight.snapshot().lives === before.lives && time < 30) {
      fight.advance(STEP);
      time += STEP;
    }
    return { time, end: fight.snapshot(), guarded: fight.guarded };
  };

  it('lasts as long as in the worlds', () => {
    expect(GRACE_SECONDS).toBe(WORLD_GRACE_SECONDS);
  });

  it('nothing hits him in the first moment, wherever in a danger he stopped', () => {
    for (const cycle of [0, 1, 2]) {
      for (let at = 0; at < R.warningSeconds; at += 0.05) expect(hitAfter('warning', cycle, at).time).toBeGreaterThan(GRACE_SECONDS);
      for (let at = 0; at < R.attackSeconds; at += 0.05) expect(hitAfter('attack', cycle, at).time).toBeGreaterThan(GRACE_SECONDS);
    }
  });

  it('is over with that attack: the next one counts again', () => {
    const { end, guarded } = hitAfter('attack', 0, 0.1);
    expect(guarded).toBe(false);
    // The high spray of the second cycle passes over whoever stays; the bite does not.
    expect(end).toMatchObject({ lives: R.lives - 1, cycle: 2, phase: 'attack' });
  });

  it('holds with the last energy too, and leaves the time of the song alone', () => {
    const idle = createFight();
    const other = createFight();
    for (const fight of [idle, other]) play(fight, ({ lives, cycle, phase }) => lives === 1 && cycle === 3 && phase === 'attack', false);
    other.setPaused(true);
    other.setPaused(false);
    for (let i = 0; i < 60; i += 1) for (const fight of [idle, other]) fight.advance(STEP);
    expect(idle.snapshot().phase).toBe('lost');
    expect(other.snapshot()).toMatchObject({ lives: 1, phase: 'attack' });
    expect(other.snapshot().phaseElapsed).toBeCloseTo(1, 1);
  });

  it('does not show as the wound of a hit, and keeps the one he had', () => {
    const fight = createFight();
    const hurt = play(fight, ({ lives }) => lives === R.lives - 1, false).invulnerability;
    fight.setPaused(true);
    fight.setPaused(false);
    expect(fight.snapshot().invulnerability).toBeCloseTo(hurt, 5);
    for (let i = 0; i < 30; i += 1) fight.advance(STEP);
    expect(fight.snapshot().invulnerability).toBeCloseTo(hurt - 0.5, 1);
    const whole = createFight();
    whole.start();
    whole.setPaused(true);
    whole.setPaused(false);
    whole.advance(STEP);
    expect(whole).toMatchObject({ guarded: true });
    expect(whole.snapshot().invulnerability).toBe(0);
  });

  it('needs no bubble after a note: the whole next warning is still to come', () => {
    const fight = createFight();
    play(fight, ({ phase }) => phase === 'recovery');
    fight.setPaused(true);
    fight.setPaused(false);
    expect(fight.guarded).toBe(false);
  });
});
