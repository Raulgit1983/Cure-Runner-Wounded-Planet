import { describe, expect, it } from 'vitest';
import { gestureAt, moonBeat, restingGesture } from './gesture';

describe('the moon shines to the beat', () => {
  it('is strongest on the first beat of every bar of three', () => {
    const peak = (beat: number) => Math.max(...Array.from({ length: 40 }, (_, i) => moonBeat(beat + i / 40, 3, false)));
    expect(peak(0)).toBeGreaterThan(0.9);
    expect(peak(3)).toBeCloseTo(peak(0));
    for (const beat of [1, 2, 4, 5]) expect(peak(beat)).toBeLessThan(peak(0) * 0.5);
  });

  it('never jumps: no flash at the bar line, with or without reduced motion', () => {
    for (const calm of [true, false]) {
      let before = moonBeat(0, 3, calm);
      // At 120 beats per minute and 60 pictures a second.
      for (let beat = 1 / 30; beat < 9; beat += 1 / 30) {
        const now = moonBeat(beat, 3, calm);
        expect(Math.abs(now - before)).toBeLessThan(calm ? 0.05 : 0.65);
        before = now;
      }
    }
  });
});

describe("the mountain's gesture", () => {
  it('starts from the sleeping state and stays complete', () => {
    expect(gestureAt(0, false, restingGesture())).toMatchObject({ tip: 0, front: 0, crest: 0, hush: 0, climb: 0, notch: 0, rise: 0, rays: 0 });
    const late = gestureAt(60, false, restingGesture());
    expect(late).toMatchObject({ tip: 1, crest: 0, hush: 0, notch: 1, rise: 1, rays: 1 });
    expect(late.front).toBeGreaterThan(Math.PI);
  });

  it('goes in order: lean, run, climb, fill, rise', () => {
    const when = (key: 'tip' | 'front' | 'climb' | 'notch' | 'rise', share: number) => {
      const whole = gestureAt(60, false, restingGesture())[key];
      let t = 0;
      while (gestureAt(t, false, restingGesture())[key] < whole * share) t += 0.02;
      return t;
    };
    const order = (['tip', 'front', 'climb', 'notch', 'rise'] as const).map((key) => when(key, 0.5));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('moves nothing in reduced motion', () => {
    for (let t = 0; t < 12; t += 0.25) expect(gestureAt(t, true, restingGesture())).toMatchObject({ tip: 0, crest: 0, rise: 0 });
  });
});
