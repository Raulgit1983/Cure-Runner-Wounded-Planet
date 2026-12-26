import { describe, expect, it } from 'vitest';
import { FakeContext } from '../fakeContext';
import { airTable, BED_RATE, createPad, DUST_EACH_SECOND, dustTable, PAD_TONE, subPartials } from './electronics';
import { createInstrumentKit, midiToHz, openingOf } from './kit';

describe('the sub', () => {
  it('is a round tone that also says something a phone can say', () => {
    for (const midi of [28, 33, 38, 43, 47]) {
      const hertz = midiToHz(midi);
      const partials = subPartials(hertz);
      expect(Math.max(...partials)).toBe(partials[0]);
      const heard = partials.filter((_, i) => hertz * (i + 1) > 330 && hertz * (i + 1) < 700);
      expect(Math.max(...heard)).toBeGreaterThan(0.15);
      partials.forEach((level, i) => hertz * (i + 1) > 1500 && expect(level).toBeLessThan(0.05));
    }
  });
});

describe('the pad', () => {
  it('opens with the light and stays inside the first version of itself', () => {
    expect(openingOf(PAD_TONE, -1)).toBe(openingOf(PAD_TONE, 0));
    expect(openingOf(PAD_TONE, 2)).toBe(openingOf(PAD_TONE, 1));
    for (let light = 0.1; light <= 1; light += 0.1) expect(openingOf(PAD_TONE, light)).toBeGreaterThan(openingOf(PAD_TONE, light - 0.1));
    expect(openingOf(PAD_TONE, 0)).toBeGreaterThan(240);
    expect(openingOf(PAD_TONE, 1)).toBeLessThan(2500);
  });

  it('is switched off after its last chord, and goes on if another one comes in time', () => {
    const context = new FakeContext();
    const kit = createInstrumentKit(context.asContext);
    const pad = createPad(kit, context.out);
    const machines = () => context.sources.filter(({ detune, startsAt, endsAt }) => detune.moves.length + detune.value !== 0 && startsAt <= context.currentTime && endsAt > context.currentTime);
    context.goTo(1);
    pad.chord(1, [48, 55, 64]);
    pad.open(1);
    context.goTo(2);
    expect(machines()).toHaveLength(6);
    const first = machines();
    pad.close(2, 'rings');
    context.goTo(4);
    pad.chord(4, [50, 57, 65]);
    pad.open(4);
    context.goTo(60);
    expect(machines()).toEqual(first);
    pad.close(60, 'rings');
    context.goTo(70);
    expect(machines()).toHaveLength(0);
    pad.chord(70, [48, 55, 64]);
    pad.open(70);
    context.goTo(71);
    expect(machines()).toHaveLength(6);
    pad.dispose();
    expect(context.sources.filter(({ connected }) => connected)).toHaveLength(0);
  });
});

describe('dust', () => {
  const seconds = 6;
  const dust = dustTable(BED_RATE, seconds);
  /** Where each grain begins: silence, then something. */
  const grains = () => {
    const found: number[] = [];
    let quiet = 0;
    dust.forEach((value, i) => {
      if (Math.abs(value) > 0.01) {
        if (quiet > 0.004 * BED_RATE) found.push(i / BED_RATE);
        quiet = 0;
      } else quiet += 1;
    });
    return found;
  };
  it('is sparse: mostly nothing', () => {
    const silent = dust.filter((value) => Math.abs(value) < 0.001).length / dust.length;
    expect(silent).toBeGreaterThan(0.85);
    expect(grains().length / seconds).toBeGreaterThan(DUST_EACH_SECOND * 0.5);
    expect(grains().length / seconds).toBeLessThan(DUST_EACH_SECOND * 1.6);
  });
  it('has no beat: its distances are as uneven as rain', () => {
    const found = grains();
    const gaps = found.slice(1).map((at, i) => at - found[i]);
    const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
    const spread = Math.sqrt(gaps.reduce((sum, gap) => sum + (gap - mean) ** 2, 0) / gaps.length);
    expect(spread / mean).toBeGreaterThan(0.6);
  });
  it('can go round without a click, and is the same every time', () => {
    for (const table of [dust, airTable(BED_RATE, 1)]) {
      expect(table.every((value) => Math.abs(value) <= 1)).toBe(true);
      expect(table[0]).toBeCloseTo(0, 6);
      expect(table[table.length - 1]).toBeCloseTo(0, 6);
    }
    expect(dustTable(BED_RATE, seconds)).toEqual(dust);
  });
});
