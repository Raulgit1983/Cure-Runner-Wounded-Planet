import { describe, expect, it } from 'vitest';
import { shadeAfterHit } from './afterHit';

describe('the look after a hit', () => {
  it('has gone when he can be hit again, and never flashes', () => {
    expect(shadeAfterHit(0, false)).toBe(1);
    expect(shadeAfterHit(0, true)).toBe(1);
    let turns = 0;
    let falling = false;
    let before = shadeAfterHit(1, false);
    for (let left = 0.99; left >= 0; left -= 0.01) {
      const now = shadeAfterHit(left, false);
      expect(now).toBeGreaterThan(0.1);
      expect(Math.abs(now - before)).toBeLessThan(0.09);
      if (now < before !== falling) turns += 1;
      falling = now < before;
      before = now;
    }
    // Fewer than three times down and up in a second.
    expect(turns).toBeLessThanOrEqual(6);
  });

  it('stays still in reduced motion', () => {
    expect(shadeAfterHit(0.9, true)).toBe(shadeAfterHit(0.5, true));
  });
});
