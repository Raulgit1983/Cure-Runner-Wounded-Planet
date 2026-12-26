import { describe, expect, it } from 'vitest';
import { ARM_MS, createTouchGuard, QUIET_MS } from './touchGuard';

/** Taps every `gap` ms from before the panel comes at 1000; the first one a button takes. */
const firstTaken = (gap: number, wayOut: boolean, until = 8000) => {
  const guard = createTouchGuard();
  guard.touch(1000 - gap / 2);
  guard.lift(1000 - gap / 2 + 30);
  guard.show(1000);
  for (let now = 1000 + gap / 2; now < until; now += gap) {
    guard.touch(now);
    guard.lift(now + 30);
    if (guard.accepts(now + 40, false, wayOut)) return now - 1000;
  }
  return null;
};

describe('a panel that comes under a tapping thumb', () => {
  it('never lets the tapping itself reach the way out', () => {
    for (const gap of [80, 120, 200, 300, QUIET_MS - 1]) expect(firstTaken(gap, true), `${gap} ms`).toBeNull();
  });

  it('begins again with the first tap that saw the panel, however fast he taps', () => {
    for (const gap of [80, 120, 200, 300, 390, 600]) {
      const taken = firstTaken(gap, false)!;
      expect(taken, `${gap} ms`).toBeGreaterThanOrEqual(ARM_MS);
      expect(taken, `${gap} ms`).toBeLessThan(ARM_MS + gap);
    }
  });

  it('opens the way out to the first touch after a pause', () => {
    const guard = createTouchGuard();
    guard.touch(980);
    guard.show(1000);
    guard.touch(1200);
    expect(guard.accepts(1240, false, true)).toBe(false);
    guard.touch(1000 + ARM_MS + 50);
    expect(guard.accepts(1000 + ARM_MS + 90, false, true)).toBe(true);
  });

  it('does not take a finger that was already down when it came to life', () => {
    const guard = createTouchGuard();
    guard.show(1000);
    guard.touch(1000 + ARM_MS - 10);
    expect(guard.accepts(1000 + ARM_MS + 500, false)).toBe(false);
  });

  it('does not take a finger that was down before it came at all', () => {
    const guard = createTouchGuard();
    guard.touch(990);
    guard.show(1000);
    guard.lift(1899);
    expect(guard.accepts(1900, false)).toBe(false);
    guard.touch(2500);
    guard.lift(2550);
    expect(guard.accepts(2560, false, true)).toBe(true);
  });

  it('lets a key or a screen reader through once it can be seen', () => {
    const guard = createTouchGuard();
    guard.touch(990);
    guard.lift(995);
    guard.show(1000);
    expect(guard.accepts(1000 + ARM_MS - 1, true)).toBe(false);
    expect(guard.accepts(1000 + ARM_MS, true)).toBe(true);
    expect(guard.accepts(1000 + ARM_MS, false)).toBe(true);
  });
});
