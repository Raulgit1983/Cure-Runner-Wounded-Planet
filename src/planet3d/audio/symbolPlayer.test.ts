import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreateSymbolPlayer, SymbolId } from '../contracts';
import { symbols } from '../game/notation';
import { FakeContext, loudness } from './fakeContext';
import { createSymbolPlayer, headsInBar, soundsInBar } from './symbolPlayer';

vi.mock('./voices', async (original) => {
  const { createVoices } = await original<typeof import('./voices')>();
  const { recordVoices } = await import('./fakeContext');
  return {
    createVoices: (context: BaseAudioContext, ...rest: [AudioNode]) =>
      recordVoices(createVoices(context, ...rest), context as unknown as FakeContext)
  };
});

const starts = (symbol: SymbolId) => {
  const steps = headsInBar(symbol);
  return steps.filter((head, i) => head >= 0 && (i === 0 || steps[i - 1] !== head)).length;
};
const leadOf = (context: FakeContext) => context.asked.filter(({ role }) => role === 'lead').sort((a, b) => a.at - b.at);
const STEP = 60 / 88 / 4;

describe('the bar of the symbols page', () => {
  it('sounds each symbol for what it is worth', () => {
    expect(starts('ee')).toBe(8);
    expect(starts('ssss')).toBe(16);
    expect(headsInBar('w')).toEqual(new Array(16).fill(0));
    expect(headsInBar('H')).toEqual([...new Array(12).fill(0), -1, -1, -1, -1]);
    expect(headsInBar('r')).toEqual([0, 0, 0, 0, -1, -1, -1, -1, 0, 0, 0, 0, -1, -1, -1, -1]);
  });
});

describe.each(['', 'a', 'b', 'c'])('playing a symbol, ?banda=%s', (variant) => {
  let context: FakeContext;
  let from = 0;
  /** Lets both clocks run, a few milliseconds at a time. */
  const run = (seconds: number, sound = true) => {
    for (let left = seconds; left > 1e-9; left -= 0.002) {
      vi.advanceTimersByTime(2);
      if (sound) context.goTo(from + performance.now() / 1000);
    }
  };
  beforeEach(() => {
    vi.stubGlobal('location', { search: variant && `?banda=${variant}` });
    vi.useFakeTimers();
    context = new FakeContext();
    from = context.currentTime - performance.now() / 1000;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  const play = (symbol: SymbolId) => {
    const create: CreateSymbolPlayer = createSymbolPlayer;
    const player = create(context.asContext, context.out);
    const seen: Array<{ step: number; head: number; at: number }> = [];
    player.play(symbol, (step, head) => seen.push({ step, head, at: context.currentTime }));
    return { player, seen };
  };

  it('lights every head in the moment it is heard', () => {
    for (const symbol of Object.keys(symbols) as SymbolId[]) {
      context = new FakeContext();
      from = -performance.now() / 1000;
      const { seen } = play(symbol);
      run(3.2);
      const lead = leadOf(context);
      expect(seen.map(({ step }) => step)).toEqual(Array.from({ length: 17 }, (_, step) => step));
      expect(seen[16].head).toBe(-1);
      const written = headsInBar(symbol);
      expect(seen.slice(0, 16).map(({ head }) => head)).toEqual(written);
      const zero = lead[0].at;
      for (const { step, at } of seen) expect(Math.abs(at - (zero + step * STEP))).toBeLessThan(0.006);
      expect(lead).toHaveLength(soundsInBar(symbol).length);
      soundsInBar(symbol).forEach(({ at, beats }, index) => {
        expect(lead[index].at).toBeCloseTo(zero + at * 4 * STEP, 6);
        expect(lead[index].seconds).toBeCloseTo((beats * 60) / 88, 6);
      });
    }
  });

  it('holds a long value until it is over', () => {
    for (const [symbol, beats] of [['h', 2], ['w', 4]] as const) {
      context = new FakeContext();
      from = -performance.now() / 1000;
      play(symbol);
      const [{ at, sources }] = leadOf(context);
      const heard = (beat: number) => Math.max(...sources.map((source) => loudness(source, at + (beat * 60) / 88)));
      const strike = Math.max(...[0.01, 0.02, 0.04, 0.06].map((beat) => heard(beat)));
      expect(heard(beats * 0.8)).toBeGreaterThan(strike * 0.15);
      expect(heard(beats)).toBeLessThan(strike * 0.05);
    }
  });

  it('replaces the bar when another symbol is tapped, and leaves nothing behind', () => {
    const { player, seen } = play('w');
    run(0.5);
    const before = seen.length;
    const other: number[] = [];
    player.play('q', (step) => other.push(step));
    run(3.2);
    expect(seen).toHaveLength(before);
    expect(other).toHaveLength(17);
    run(1);
    expect(leadOf(context).length).toBeGreaterThan(1);
    for (const { sources } of leadOf(context)) for (const node of sources) expect(node.connected).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('counts the bar with its lights when the device gives no sound', () => {
    const { seen } = play('q');
    run(4, false);
    expect(seen.map(({ step }) => step)).toEqual(Array.from({ length: 17 }, (_, step) => step));
    const silent: number[] = [];
    createSymbolPlayer(null, null).play('h', (step) => silent.push(step));
    run(3, false);
    expect(silent).toHaveLength(17);
  });
});
