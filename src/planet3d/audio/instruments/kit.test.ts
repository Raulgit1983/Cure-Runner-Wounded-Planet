import { describe, expect, it } from 'vitest';
import { FakeContext, FakeNode } from '../fakeContext';
import { createSub } from './electronics';
import { createInstrumentKit, endOf, type InstrumentKit, type Prepared } from './kit';
import { createCelesta } from './mallets';
import { createFeltPiano } from './keys';
import { createCello, createPizzicato, createStrings } from './strings';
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

describe('a volume on the way of a note', () => {
  const all: Record<string, (kit: InstrumentKit) => Prepared> = { ...players, pizzicato: createPizzicato, piano: createFeltPiano };
  it.each(Object.keys(all))('is shut until it is told how loud to be: %s', (name) => {
    const context = new FakeContext();
    const air = { hertz: 2000, q: 1, peak: 0.2, rises: 0.01, settles: 0.1, stays: 0.2, goes: 0.04 };
    for (const own of [undefined, air]) all[name](createInstrumentKit(context.asContext))(context.out, { at: 1, seconds: 1, midi: 60, level: 0.3, air: own });
    /** What the first sample would go through if everything it is told came one sample late. */
    const behind = (node: FakeNode, seen: FakeNode[] = []): number => {
      if (seen.includes(node)) return 0;
      const next = node.to.filter((to): to is FakeNode => to instanceof FakeNode);
      return Math.abs(node.kind === 'gain' ? node.gain.value : 1) * (node.to.length ? Math.max(0, ...next.map((to) => behind(to, [...seen, node]))) : 1);
    };
    // Nothing but what is always as quiet as this: the felt that comes back on a string.
    for (const source of context.sources) if (source.endsAt < 5) expect(behind(source)).toBeLessThan(0.01);
  });
});
