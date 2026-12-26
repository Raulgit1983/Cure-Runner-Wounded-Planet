import { describe, expect, it } from 'vitest';
import { ARM_MS, createTouchGuard, QUIET_MS } from './touchGuard';

/** Taps every `gap` ms from before the panel comes at 1000; the first one its button takes. */
const firstTaken = (gap: number, until = 8000) => {
  const guard = createTouchGuard();
  guard.touch(1000 - gap / 2);
  guard.show(1000);
  for (let now = 1000 + gap / 2; now < until; now += gap) {
    guard.touch(now);
    if (guard.accepts(now + 40, false)) return now - 1000;
  }
  return null;
};

describe('a panel that comes under a tapping thumb', () => {
  it('never answers to the tapping itself', () => {
    for (const gap of [80, 120, 200, 300, QUIET_MS - 1]) expect(firstTaken(gap), `${gap} ms`).toBeNull();
  });

  it('answers to the first touch after a pause', () => {
    const guard = createTouchGuard();
    guard.touch(980);
    guard.show(1000);
    guard.touch(1200);
    expect(guard.accepts(1240, false)).toBe(false);
    guard.touch(1000 + ARM_MS + 50);
    expect(guard.accepts(1000 + ARM_MS + 90, false)).toBe(true);
  });

  it('does not take a finger that was already down when it came to life', () => {
    const guard = createTouchGuard();
    guard.show(1000);
    guard.touch(1000 + ARM_MS - 10);
    expect(guard.accepts(1000 + ARM_MS + 500, false)).toBe(false);
  });

  it('lets a key or a screen reader through once it can be seen', () => {
    const guard = createTouchGuard();
    guard.touch(990);
    guard.show(1000);
    expect(guard.accepts(1000 + ARM_MS - 1, true)).toBe(false);
    expect(guard.accepts(1000 + ARM_MS, true)).toBe(true);
    expect(guard.accepts(1000 + ARM_MS, false)).toBe(true);
  });
});
