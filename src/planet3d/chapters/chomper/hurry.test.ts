import { describe, expect, it } from 'vitest';
import { createHurry, HURRY_AFTER, HURRY_HOLD } from './hurry';

const STEP = 1 / 60;
const LONG = 25;
/** Seconds until the poster, with a finger down between `down` and `up`. */
const lasts = (down: number, up: number) => {
  const hurry = createHurry();
  let shown = 0;
  let now = 0;
  while (shown < LONG) {
    if (now >= down && now - STEP < down) hurry.press(shown);
    if (now >= up && now - STEP < up) hurry.release();
    const went = hurry.step(STEP);
    expect(went).toBeGreaterThan(0);
    shown += went;
    now += STEP;
  }
  return now;
};

describe('a finger over the ending', () => {
  it('takes nothing away when it only rests', () => {
    for (const rest of [0.1, 1.1, HURRY_HOLD - 0.1]) expect(lasts(4, 4 + rest)).toBeCloseTo(LONG, 1);
  });

  it('gives the song back when it goes up', () => {
    expect(lasts(4, 4 + HURRY_HOLD + 1)).toBeCloseTo(LONG, 1);
  });

  it('brings the poster sooner while it stays down', () => {
    expect(lasts(4, Infinity)).toBeLessThan(11);
    // The touch for the last note is not one.
    expect(lasts(HURRY_AFTER - 0.5, Infinity)).toBeCloseTo(LONG, 1);
  });
});
