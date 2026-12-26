import { describe, expect, it } from 'vitest';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { createRandom } from '../../core/random';
import { createForestPlan, GLADE_HEIGHT, LOW_GROWTH, PATH_CLEARANCE, shiftForGoal } from './plan';
import { createYawn, LONG_YAWN, longYawn, YAWN_SECONDS } from './yawns';

describe('the plan of the forest', () => {
  const plan = createForestPlan();
  const everything = [...plan.glades, ...plan.sprouts, ...plan.trees, ...plan.spears, ...plan.roots];

  it('is the same forest every time', () => {
    expect(createForestPlan()).toEqual(plan);
  });

  it('leaves the path free', () => {
    for (const spot of everything) {
      expect(Math.abs(spot.latitude) * PLANET_RADIUS, `${spot.angle}`).toBeGreaterThanOrEqual(PATH_CLEARANCE);
    }
  });

  it('keeps the trees on the far side, or well below the picture of the run', () => {
    for (const { latitude } of plan.trees) expect(latitude < 0 || latitude > 0.9).toBe(true);
  });

  it('grows only low things between the path and us', () => {
    for (const spot of plan.glades) if (spot.latitude > 0 && spot.latitude < 0.3) expect(spot.size * GLADE_HEIGHT).toBeLessThan(LOW_GROWTH);
  });

  it('brings a great tree to where the run ends', () => {
    for (const angle of [-1, 0, 7.3, 33.4, 171.9]) {
      const shift = shiftForGoal(plan.trees, angle);
      expect(Math.abs(shift)).toBeLessThanOrEqual(Math.PI / 4 + 1e-9);
      const nearest = Math.min(
        ...plan.trees.filter(({ kind }) => kind === 'great').map((tree) => Math.abs(Math.sin((tree.angle + shift - angle) / 2)))
      );
      expect(nearest).toBeCloseTo(0);
    }
  });

  it('has a light for the heart and fits the lights of the world', () => {
    expect(plan.glades.length).toBeLessThanOrEqual(96);
    expect(plan.heart).toBe(0);
  });
});

describe('a yawn', () => {
  const run = (hazardIn: number, calm: boolean, seconds = 120) => {
    const yawn = createYawn(createRandom(3));
    let widest = 0;
    for (let t = 0; t < seconds; t += 1 / 60) {
      yawn.update(1 / 60, hazardIn, calm);
      widest = Math.max(widest, yawn.open);
    }
    return widest;
  };

  it('comes now and then', () => expect(run(Infinity, false)).toBeGreaterThan(0.95));
  it('waits while something to jump is near', () => expect(run(YAWN_SECONDS, false)).toBe(0));
  it('is likely when he arrives', () => {
    const yawn = createYawn(createRandom(8));
    let yawned = 0;
    for (let visit = 0; visit < 40; visit += 1) {
      yawn.rest();
      yawn.meet();
      let widest = 0;
      for (let t = 0; t < 2.2; t += 1 / 60) {
        yawn.update(1 / 60, Infinity, false);
        widest = Math.max(widest, yawn.open);
      }
      if (widest > 0.95) yawned += 1;
    }
    expect(yawned).toBeGreaterThan(20);
    expect(yawned).toBeLessThan(40);
  });
  it('stays asleep in reduced motion', () => expect(run(Infinity, true)).toBe(0));

  it('is read from the clock of the ending, so a hurried player sees it whole', () => {
    expect(longYawn(LONG_YAWN.from)).toBe(0);
    expect(longYawn(LONG_YAWN.open)).toBe(1);
    expect(longYawn(30)).toBeCloseTo(0.14);
  });
});
