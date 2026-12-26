import { describe, expect, it } from 'vitest';
import { FakeContext } from '../fakeContext';
import { createSub } from './electronics';
import { createInstrumentKit, endOf, type InstrumentKit, type Prepared } from './kit';
import { createCelesta } from './mallets';
import { createCello, createStrings } from './strings';
import { createClarinet, createReedOrgan } from './winds';

const players: Record<string, (kit: InstrumentKit) => Prepared> = {
  clarinet: createClarinet, organ: createReedOrgan, celesta: createCelesta, strings: createStrings, cello: createCello, sub: createSub
};
/** Seconds that a note of 0.125 s sounds when it is asked for `late` seconds after its beat. */
const soundsFor = (make: (kit: InstrumentKit) => Prepared, late: number, seconds = 0.125) => {
  const context = new FakeContext();
  context.currentTime = 1 + late;
  make(createInstrumentKit(context.asContext))(context.out, { at: 1, seconds, midi: 60, level: 0.3 });
  const starts = Math.min(...context.sources.map(({ startsAt }) => startsAt));
  return { starts, seconds: Math.max(...context.sources.map(({ endsAt }) => endsAt)) - starts };
};

describe('a note that is touched late', () => {
  it('ends where it is written while enough of it is left', () => {
    expect(endOf(1, { at: 1, seconds: 0.5 })).toBe(1.5);
    expect(endOf(1.3, { at: 1, seconds: 0.5 })).toBe(1.5);
  });

  it('is heard as a note and not as a click, and never for longer than it is worth', () => {
    // A semicorchea at 120, eight hundredths late: 0.045 s of it are left.
    expect(endOf(1.08, { at: 1, seconds: 0.125 })).toBeCloseTo(1.17, 9);
    expect(endOf(1.08, { at: 1, seconds: 0.07 })).toBeCloseTo(1.15, 9);
    for (let late = 0; late < 0.3; late += 0.01) {
      const sounds = endOf(1 + late, { at: 1, seconds: 0.125 }) - (1 + late);
      expect(sounds).toBeGreaterThanOrEqual(0.09 - 1e-9);
      expect(sounds).toBeLessThanOrEqual(0.125 + 1e-9);
    }
  });

  it.each(Object.keys(players))('so does %s', (name) => {
    const { starts, seconds } = soundsFor(players[name], 0.1);
    expect(starts).toBeCloseTo(1.102, 6);
    expect(seconds).toBeGreaterThanOrEqual(0.09 - 1e-6);
    // And on its beat it is as long as ever.
    expect(soundsFor(players[name], -0.5).seconds).toBeGreaterThanOrEqual(0.125 - 1e-6);
  });
});
