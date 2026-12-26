import { describe, expect, it } from 'vitest';
import { QUIET_MS, TouchArming } from './arming';

/** A whole touch, and whether the button under it heard it. */
const tap = (arming: TouchArming, at: number, lasts = 60) => {
  arming.press(at);
  arming.lift(at + lasts);
  return arming.accepts(at + lasts);
};

describe('what appears under a finger', () => {
  it('answers once it has been there for a moment', () => {
    const arming = new TouchArming();
    arming.show(1000);
    expect(tap(arming, 1000 + QUIET_MS - 1)).toBe(false);
    arming.show(5000);
    expect(tap(arming, 5000 + QUIET_MS)).toBe(true);
  });

  it('never answers to somebody who keeps tapping to hurry what came before', () => {
    const arming = new TouchArming();
    arming.show(0);
    let at = 90;
    for (let taps = 0; taps < 40; taps += 1, at += 330) expect(tap(arming, at)).toBe(false);
    // He stops, looks, and touches.
    expect(tap(arming, at + QUIET_MS)).toBe(true);
  });

  it('waits for the finger that was already down when it appeared', () => {
    const arming = new TouchArming();
    arming.press(0);
    arming.show(100);
    arming.lift(4000);
    expect(tap(arming, 4000 + QUIET_MS - 1)).toBe(false);
  });

  it('does not count a touch that began too early and was held', () => {
    const arming = new TouchArming();
    arming.show(0);
    expect(tap(arming, QUIET_MS / 2, 3000)).toBe(false);
  });

  it('answers to a click without a touch, as a screen reader sends it', () => {
    const arming = new TouchArming();
    arming.show(0);
    expect(arming.accepts(100)).toBe(false);
    expect(arming.accepts(100 + QUIET_MS)).toBe(true);
    expect(arming.accepts(120 + QUIET_MS)).toBe(true);
  });

  it('is deaf while it is not on screen, and begins again when it comes back', () => {
    const arming = new TouchArming();
    expect(tap(arming, 9000)).toBe(false);
    arming.show(0);
    arming.hide();
    expect(tap(arming, 9000)).toBe(false);
    arming.show(10000);
    expect(tap(arming, 10100)).toBe(false);
  });

  it('counts from when it was drawn, however late', () => {
    const arming = new TouchArming();
    arming.show(0);
    arming.seen(900);
    expect(tap(arming, 1000)).toBe(false);
    expect(tap(arming, 1060 + QUIET_MS)).toBe(true);
  });

  it('is not fooled by a busy phone that tells of a click after the next touch', () => {
    const arming = new TouchArming();
    arming.show(0);
    for (let at = 330; at < 5000; at += 330) {
      arming.press(at);
      arming.lift(at);
      expect(arming.accepts(at - 330)).toBe(false);
      expect(arming.accepts(at)).toBe(false);
    }
  });

  it('can ask for a longer moment', () => {
    const arming = new TouchArming(1000);
    arming.show(0);
    expect(tap(arming, 900)).toBe(false);
    expect(tap(arming, 960 + 1000)).toBe(true);
  });
});
