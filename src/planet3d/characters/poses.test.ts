import { describe, expect, it } from 'vitest';
import type { HeroMotion } from '../contracts';
import { FIXED_STEP } from '../content/worldConfig';
import { createJumper } from '../game/jumpPhysics';
import { bounceAt, createHeroMover, hitAt, HERO_STYLES, landingAt, MAX_TURN, type Bounce, type HeroPose } from './poses';
import { createSpring } from './springs';

const NAMES = ['devi', 'lovu', 'divu'] as const;
const LENS_LIMIT = (28 * Math.PI) / 180;

const still = (): HeroMotion => ({
  height: 0, floor: 0, jumps: 0, energy: 1, velocityY: 0, grounded: true,
  hitLockSeconds: 0, landingLockSeconds: 0, finished: false, beats: 0, pace: 1
});

/** Plays `seconds` at 112 beats per minute and hands over every pose. */
const play = (
  name: (typeof NAMES)[number],
  seconds: number,
  options: { calm?: boolean; motion?: HeroMotion; direct?: (motion: HeroMotion, time: number) => void; seen: (pose: HeroPose, time: number) => void }
) => {
  const mover = createHeroMover(HERO_STYLES[name], 5);
  const motion = options.motion ?? still();
  for (let time = 0; time < seconds; time += FIXED_STEP) {
    motion.beats += (112 / 60) * FIXED_STEP;
    options.direct?.(motion, time);
    mover.update(motion, FIXED_STEP, options.calm ?? false);
    options.seen(mover.pose, time);
  }
  return mover;
};

describe('springs', () => {
  it('arrive without passing when critically damped, and pass once when loose', () => {
    const [tight, loose] = [createSpring(), createSpring()];
    let [mostTight, mostLoose] = [0, 0];
    for (let i = 0; i < 120; i += 1) {
      mostTight = Math.max(mostTight, tight.follow(1, FIXED_STEP, 13));
      mostLoose = Math.max(mostLoose, loose.follow(1, FIXED_STEP, 13, 0.45));
    }
    expect(mostTight).toBeLessThan(1.001);
    expect(mostLoose).toBeGreaterThan(1.1);
    expect(tight.value).toBeCloseTo(1, 3);
    expect(loose.value).toBeCloseTo(1, 2);
  });

  it('stay quiet through a long hitch and stand still when no time passes', () => {
    const spring = createSpring();
    spring.follow(1, 0.1, 40, 0.75);
    expect(Math.abs(spring.value)).toBeLessThan(1.5);
    const { value } = spring;
    spring.follow(5, 0, 40);
    expect(spring.value).toBe(value);
  });
});

describe('the run', () => {
  const at = (beats: number): Bounce => ({ ...bounceAt(HERO_STYLES.divu, beats, { hop: 0, stretch: 1, side: 0 }) });

  it('touches the ground on the beat and on the half beat, at every tempo', () => {
    for (const beat of [0, 0.5, 1, 7.5, 128]) expect(at(beat).hop).toBeCloseTo(0, 6);
    expect(at(0.25).hop).toBeCloseTo(HERO_STYLES.divu.hop, 6);
    expect(at(0.75).hop).toBeCloseTo(HERO_STYLES.divu.hop * 0.75, 6);
  });

  it('is lowest just after the ground and tallest on the way over', () => {
    const heights = Array.from({ length: 50 }, (_, i) => at(i / 100).stretch);
    expect(heights.indexOf(Math.min(...heights))).toBeLessThan(6);
    const tallest = heights.indexOf(Math.max(...heights)) / 50;
    expect(tallest).toBeGreaterThan(0.4);
    expect(tallest).toBeLessThan(0.7);
  });

  it('sways to one side on the beat and to the other on the half beat', () => {
    expect(at(3).side).toBeCloseTo(1, 6);
    expect(at(3.5).side).toBeCloseTo(-1, 6);
  });

  it('follows the beat even when no time passes between two pictures', () => {
    const motion = still();
    const mover = play('divu', 2, { motion, seen: () => undefined });
    motion.beats = 40;
    mover.update(motion, 0, false);
    const low = mover.pose.hop;
    motion.beats = 40.25;
    mover.update(motion, 0, false);
    expect(low).toBeLessThan(0.01);
    expect(mover.pose.hop).toBeGreaterThan(0.12);
  });

  it.each(NAMES)('%s never turns the open eye away from the lens', (name) => {
    let most = 0;
    play(name, 20, { seen: ({ turn }) => (most = Math.max(most, Math.abs(turn))) });
    expect(most).toBeLessThan(LENS_LIMIT);
    expect(MAX_TURN).toBeLessThan(LENS_LIMIT);
  });
});

describe('the landing', () => {
  it('goes down to its lowest and comes back to rest', () => {
    for (const name of NAMES) {
      const { landing } = HERO_STYLES[name];
      expect(landingAt(landing, landing.hold, 1)).toBeCloseTo(landing.low, 2);
      expect(landingAt(landing, 1.2, 1)).toBeCloseTo(1, 3);
      // A softer landing squashes less.
      expect(landingAt(landing, landing.hold, 0.4)).toBeCloseTo(1 + (landing.low - 1) * 0.4, 2);
    }
  });

  it('passes its rest only for those who are made of rubber', () => {
    const highest = (name: (typeof NAMES)[number]) =>
      Math.max(...Array.from({ length: 80 }, (_, i) => landingAt(HERO_STYLES[name].landing, i / 100, 1)));
    expect(highest('lovu')).toBeLessThanOrEqual(1);
    expect(highest('devi')).toBeGreaterThan(1.02);
    expect(highest('divu')).toBeGreaterThan(1.05);
  });
});

/** A real jump, with the button held a moment; a second press if asked for. */
const jumpWith = (second: boolean) => {
  const jumper = createJumper();
  return (motion: HeroMotion, time: number) => {
    const step = Math.round(time / FIXED_STEP);
    if (step === 60 || (second && step === 82)) jumper.press();
    if (step === 70 || step === 90) jumper.release();
    jumper.step(FIXED_STEP);
    Object.assign(motion, { height: jumper.height, velocityY: jumper.velocityY, grounded: jumper.grounded, jumps: jumper.jumpsUsed });
  };
};

describe('the jump', () => {
  it.each(NAMES)('%s stretches going up and is squashed by the ground', (name) => {
    let [tallest, lowest] = [0, 2];
    play(name, 3, {
      direct: jumpWith(false),
      seen: ({ stretch }, time) => {
        if (time < 1) return;
        tallest = Math.max(tallest, stretch);
        lowest = Math.min(lowest, stretch);
      }
    });
    expect(tallest).toBeGreaterThan(1.05);
    expect(lowest).toBeLessThan(0.95);
    expect(lowest).toBeGreaterThan(0.5);
  });

  it('only Divu goes all the way round, only on the second jump, and ends upright', () => {
    const rolled = (name: (typeof NAMES)[number], second: boolean) => {
      let most = 0;
      const mover = play(name, 3, { direct: jumpWith(second), seen: ({ roll }) => (most = Math.max(most, Math.abs(roll))) });
      expect(mover.pose.roll).toBeCloseTo(0, 6);
      return most;
    };
    expect(rolled('divu', true)).toBeGreaterThan(6);
    expect(rolled('divu', false)).toBeCloseTo(0, 6);
    expect(rolled('devi', true)).toBe(0);
    expect(rolled('lovu', true)).toBe(0);
  });
});

describe('a hit, the finish and the energy', () => {
  it('rises fast, fades and is over with its lock', () => {
    expect(hitAt(0)).toBe(0);
    expect(hitAt(0.55)).toBe(0);
    expect(hitAt(0.4)).toBe(1);
    expect(hitAt(0.02)).toBeLessThan(0.05);
  });

  it.each(NAMES)('%s is thrown back, away from where he runs', (name) => {
    let back = 0;
    const motion = still();
    play(name, 2.5, {
      motion,
      direct: (now, time) => (now.hitLockSeconds = Math.max(0, 0.55 - (time - 1)) * (time >= 1 ? 1 : 0)),
      seen: ({ lean, roll }, time) => (back = time > 1 && time < 1.55 ? Math.min(back, lean + roll) : back)
    });
    expect(back).toBeLessThan(-0.1);
  });

  it.each(NAMES)('%s ends facing the lens, with his light on', (name) => {
    const motion = { ...still(), finished: true };
    const { pose } = play(name, 3, { motion, seen: () => undefined });
    expect(Math.abs(pose.turn)).toBeLessThan(0.01);
    expect(pose.glow).toBeGreaterThan(0.95);
  });

  it('loses light with the energy and gets it back', () => {
    const motion = { ...still(), energy: 1 / 3, pace: 0 };
    const mover = play('lovu', 3, { motion, seen: () => undefined });
    expect(mover.pose.tired).toBeCloseTo(2 / 3, 2);
    motion.energy = 1;
    for (let i = 0; i < 180; i += 1) mover.update(motion, FIXED_STEP, false);
    expect(mover.pose.tired).toBeCloseTo(0, 2);
  });
});

describe('waiting', () => {
  it('blinks every few seconds and never at the same moment for two of them', () => {
    const blinks = (seed: number) => {
      const mover = createHeroMover(HERO_STYLES.devi, seed);
      const motion = { ...still(), pace: 0 };
      const times: number[] = [];
      let open = true;
      for (let time = 0; time < 60; time += FIXED_STEP) {
        mover.update(motion, FIXED_STEP, false);
        const shut = mover.pose.eye < 0.5;
        if (shut && open) times.push(time);
        open = !shut;
      }
      return times;
    };
    const [one, other] = [blinks(11), blinks(47)];
    expect(one.length).toBeGreaterThan(9);
    expect(one.length).toBeLessThan(30);
    expect(one).toEqual(blinks(11));
    expect(one).not.toEqual(other);
  });
});

describe('reduced motion', () => {
  it.each(NAMES)('%s neither bounces, squashes nor rolls, and still says what he does', (name) => {
    let [hop, roll, most, least] = [0, 0, 1, 1];
    play(name, 4, {
      calm: true,
      direct: jumpWith(true),
      seen: (pose) => {
        hop = Math.max(hop, pose.hop);
        roll = Math.max(roll, Math.abs(pose.roll));
        most = Math.max(most, pose.stretch);
        least = Math.min(least, pose.stretch);
      }
    });
    expect(hop).toBe(0);
    expect(roll).toBe(0);
    expect(most).toBeLessThanOrEqual(1.04);
    expect(least).toBeGreaterThanOrEqual(0.96);
  });
});

it('never hands over a number that is not one', () => {
  for (const name of NAMES) {
    play(name, 4, {
      direct: jumpWith(true),
      seen: (pose) => {
        for (const value of Object.values(pose)) if (!Number.isFinite(value)) throw new Error(name);
      }
    });
  }
});
